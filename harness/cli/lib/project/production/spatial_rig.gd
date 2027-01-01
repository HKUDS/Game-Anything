extends XROrigin3D

signal focus_changed(target)
signal grabbed(target)
signal released(target)
signal teleported(destination)
signal placed(target, destination)
signal selected(hand, target)
signal interaction_blocked(hand, target)

@export var confirm_action: StringName = &"ax_button"
@export var placement_path: NodePath
@export var placement_size := Vector3(0.5,1.9,0.5)
@export var start_on_ready := false
@export var desktop_preview := false
var preview_left := false
var left_focus: Node3D
var left_held: Node3D
var left_offset := Transform3D.IDENTITY
var left_pressed := false
var confirm_pressed := [false,false]
var suspended := false
var tape: Array = []
var recording := false

func _ready():
	if start_on_ready:
		var result := start_xr()
		if not live:
			push_warning(result)

func _notification(what):
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT or what == NOTIFICATION_APPLICATION_PAUSED:
		set_suspended(true)
	if what == NOTIFICATION_APPLICATION_FOCUS_IN or what == NOTIFICATION_APPLICATION_RESUMED:
		set_suspended(false)

func set_suspended(value: bool):
	suspended = value
	if value:
		cancel_hands()

func cancel_hands():
	sample(Transform3D.IDENTITY, false, false)
	sample(Transform3D.IDENTITY, false, false, true)
	# Require release after a system overlay or controller reconnection.
	pressed = true
	left_pressed = true
	confirm_pressed = [true,true]

@export var augmented: bool = @ar@
@export var reach: float = @reach@
@export var action: StringName = &"@grab@"
@export_flags_3d_physics var layers: int = @mask@

var focused: Node3D
var held: Node3D
var offset := Transform3D.IDENTITY
var pressed := false
var live := false
var previous_xr := false
var previous_alpha := false
var previous_blend: int
var interface_used: XRInterface

func start_xr() -> String:
	if live:
		return "already-active"
	var xr := XRServer.find_interface("OpenXR")
	if xr == null or not xr.is_initialized():
		return "unavailable"
	previous_alpha = get_viewport().transparent_bg
	previous_xr = get_viewport().use_xr
	previous_blend = xr.environment_blend_mode
	if augmented:
		if XRInterface.XR_ENV_BLEND_MODE_ALPHA_BLEND not in xr.get_supported_environment_blend_modes():
			return "passthrough-unavailable"
		xr.environment_blend_mode = XRInterface.XR_ENV_BLEND_MODE_ALPHA_BLEND
		if xr.environment_blend_mode != XRInterface.XR_ENV_BLEND_MODE_ALPHA_BLEND:
			return "passthrough-unavailable"
		get_viewport().transparent_bg = true
	interface_used = xr
	get_viewport().use_xr = true
	live = true
	return "ar" if augmented else "vr"

func stop_xr():
	cancel_hands()
	if live:
		get_viewport().use_xr = previous_xr
		get_viewport().transparent_bg = previous_alpha
		if augmented and interface_used != null and interface_used.is_initialized():
			interface_used.environment_blend_mode = previous_blend
	interface_used = null
	live = false

func _exit_tree():
	stop_xr()

# Call on a confirmed action inside a physics tick. A tracked ray must hit
# a tagged level surface first. The clearance shape must fit at the result.
func confirm_surface(pose: Transform3D, tracked: bool, prop: Node3D = null, size := Vector3(0.5,1.9,0.5)) -> bool:
	if suspended or is_instance_valid(left_held) or not tracked or not pose.is_finite() or not pose.basis.is_conformal() or pose.basis.determinant() <= 0 or is_instance_valid(held):
		return false
	if not size.is_finite() or size.x <= 0 or size.y <= 0 or size.z <= 0:
		return false
	if augmented and (not is_instance_valid(prop) or not prop.is_in_group("placeable")):
		return false
	if not augmented and prop != null:
		return false
	var space := get_world_3d().direct_space_state
	var ray := PhysicsRayQueryParameters3D.create(pose.origin, pose.origin - pose.basis.z.normalized() * reach, layers)
	var hit := space.intersect_ray(ray)
	if hit.is_empty() or hit.normal.dot(Vector3.UP) < 0.95:
		return false
	if not hit.collider.is_in_group("placement" if augmented else "teleport"):
		return false
	var point: Vector3 = hit.position
	var clearance := PhysicsShapeQueryParameters3D.new()
	var box := BoxShape3D.new()
	box.size = size
	clearance.shape = box
	clearance.transform = Transform3D(Basis.IDENTITY, point + Vector3.UP * (size.y / 2 + 0.01))
	clearance.collision_mask = layers
	if not space.intersect_shape(clearance, 1).is_empty():
		return false
	if augmented:
		prop.global_position = point
		placed.emit(prop,point)
	else:
		var delta: Vector3 = point - $Head.global_position
		delta.y = point.y - global_position.y
		global_position += delta
		teleported.emit(point)
	return true

func preview_point(pixel: Vector2, down: bool, confirm: bool):
	var camera: Camera3D = $Head
	var origin := camera.project_ray_origin(pixel)
	var direction := camera.project_ray_normal(pixel)
	var aim := Transform3D(Basis.looking_at(direction, camera.global_transform.basis.y),origin)
	var left := Input.is_key_pressed(KEY_SHIFT)
	if left != preview_left:
		input_pose(preview_left,aim,false,false,false)
		preview_left = left
	return input_pose(left,aim,down,confirm,true)

func _physics_process(_delta):
	if desktop_preview and not live and not suspended:
		preview_point(get_viewport().get_mouse_position(),Input.is_mouse_button_pressed(MOUSE_BUTTON_LEFT),Input.is_mouse_button_pressed(MOUSE_BUTTON_RIGHT))
		return
	if not live or suspended:
		return
	if interface_used == null or not interface_used.is_initialized():
		stop_xr()
		return
	for hand: XRController3D in [$Hand,$LeftHand]:
		var valid := hand.get_has_tracking_data()
		input_pose(hand == $LeftHand, hand.global_transform, hand.is_button_pressed(action), hand.is_button_pressed(confirm_action), valid)

# One data path for controller input, desktop simulation and replay.
func input_pose(left: bool, pose: Transform3D, down: bool, confirm: bool, tracked: bool):
	if recording and tape.size() < 36000 and pose.is_finite() and pose.basis.is_conformal() and pose.basis.determinant() > 0:
		var q := pose.basis.orthonormalized().get_rotation_quaternion()
		tape.append([Engine.get_physics_frames(),left,pose.origin.x,pose.origin.y,pose.origin.z,q.x,q.y,q.z,q.w,down,confirm,tracked])
	var target = sample(pose,down,tracked,left)
	var idx := int(left)
	var activated: bool = confirm and not confirm_pressed[idx] and tracked and not suspended
	confirm_pressed[idx] = confirm or not tracked
	if activated:
		if is_instance_valid(target) and target.is_in_group("selectable"):
			selected.emit("left" if left else "right",target)
		else:
			var prop = get_node_or_null(placement_path) if augmented and not placement_path.is_empty() else null
			confirm_surface(pose,true,prop,placement_size)
	return target

func replay_row(row: Array) -> bool:
	if live or row.size() != 12:
		return false
	for i in [1,9,10,11]:
		if typeof(row[i]) != TYPE_BOOL:
			return false
	for i in [0,2,3,4,5,6,7,8]:
		if typeof(row[i]) not in [TYPE_FLOAT,TYPE_INT] or not is_finite(row[i]):
			return false
	var q := Quaternion(row[5],row[6],row[7],row[8])
	if not q.is_normalized():
		return false
	input_pose(row[1],Transform3D(Basis(q),Vector3(row[2],row[3],row[4])),row[9],row[10],row[11])
	return true

# Test translation continuously and the final orientation at the destination.
func move_prop(body: StaticBody3D, desired: Transform3D) -> bool:
	var space := get_world_3d().direct_space_state
	for owner_id in body.get_shape_owners():
		if body.is_shape_owner_disabled(owner_id):
			continue
		for index in body.shape_owner_get_shape_count(owner_id):
			var query := PhysicsShapeQueryParameters3D.new()
			query.exclude = [body.get_rid()]
			query.collision_mask = body.collision_mask
			query.shape = body.shape_owner_get_shape(owner_id,index)
			query.transform = body.global_transform * body.shape_owner_get_transform(owner_id)
			query.motion = desired.origin - body.global_position
			if space.cast_motion(query)[0] < 1.0:
				return false
			query.motion = Vector3.ZERO
			query.transform = desired * body.shape_owner_get_transform(owner_id)
			var contacts := space.collide_shape(query,32)
			for i in range(0,contacts.size(),2):
				if contacts[i].distance_to(contacts[i+1]) > 0.0001:
					return false
	body.global_transform = desired
	return true

func sample(pose: Transform3D, down: bool, tracked: bool, left := false):
	var target: Node3D
	var item: Node3D = left_held if left else held
	var other: Node3D = held if left else left_held
	var prior: Node3D = left_focus if left else focused
	var previous := left_pressed if left else pressed
	var relative := left_offset if left else offset
	var acquired := false
	var dropped: Node3D
	var blocked := false
	if not suspended and tracked and pose.is_finite() and pose.basis.is_conformal() and pose.basis.determinant() > 0:
		pose = pose.orthonormalized()
		var query := PhysicsRayQueryParameters3D.create(pose.origin, pose.origin - pose.basis.z * reach, layers)
		var hit := get_world_3d().direct_space_state.intersect_ray(query)
		target = hit.get("collider")
		if is_instance_valid(item) and down:
			blocked = not move_prop(item,pose * relative)
		elif down and not previous and target != other and target is StaticBody3D and target.is_in_group("grabbable"):
			item = target
			relative = pose.affine_inverse() * item.global_transform
			acquired = true
	else:
		tracked = false
	if is_instance_valid(item) and (not tracked or not down):
		dropped = item
		item = null
	if left:
		left_held = item
		left_focus = target
		left_pressed = down or not tracked
		left_offset = relative
	else:
		held = item
		focused = target
		pressed = down or not tracked
		offset = relative
	if acquired:
		grabbed.emit(item)
	if dropped:
		released.emit(dropped)
	if blocked:
		interaction_blocked.emit("left" if left else "right",item)
	if target != prior:
		focus_changed.emit(target)
	return target
