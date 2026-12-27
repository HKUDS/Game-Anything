extends Control

# Attach to a full-size Control or Window. Both views share the parent's
# World3D and the game's existing simulation, lights and streaming pager.
@export_range(1,2) var count := 2
@export_range(0.5,1.0) var render_scale := 1.0
var views: Array[SubViewport] = []
var cameras: Array[Camera3D] = []
var _mounts: Array[Node3D] = []

func _ready():
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	for i in count:
		var panel := SubViewportContainer.new()
		panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
		panel.stretch = true
		add_child(panel)
		var view := SubViewport.new()
		view.world_3d = get_viewport().world_3d
		view.scaling_3d_scale = render_scale
		panel.add_child(view)
		var cam := Camera3D.new()
		cam.far = 550.0
		view.add_child(cam)
		cam.make_current()
		views.append(view)
		cameras.append(cam)
		_mounts.append(null)
	resized.connect(_layout)
	_layout()

func _layout():
	for i in views.size():
		var panel := views[i].get_parent() as Control
		panel.position = Vector2(floori(size.x*i/views.size()),0)
		panel.size = Vector2(floori(size.x*(i+1)/views.size())-panel.position.x,size.y)

# A null mount gives the host direct control of that camera.
func follow(index: int, mount: Node3D) -> bool:
	if index<0 or index>=cameras.size():
		return false
	if mount!=null and (not mount.is_inside_tree() or mount.get_world_3d()!=views[index].world_3d):
		return false
	_mounts[index] = mount
	return true

func _process(_delta):
	for i in _mounts.size():
		var target := _mounts[i]
		if is_instance_valid(target) and target.is_inside_tree() and not target.is_queued_for_deletion():
			cameras[i].global_transform = target.global_transform.orthonormalized()

# Optional loading-screen pass. Call only after placing cameras and mounting
# spawn sectors. No physics ticks or route samples advance in this call.
func prime() -> Dictionary:
	if views.is_empty() or not is_inside_tree() or DisplayServer.get_name()=="headless":
		return {}
	var previous := []
	for view in views:
		previous.append(view.render_target_update_mode)
		view.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	var begin := Time.get_ticks_usec()
	for camera in cameras:
		camera.force_update_transform()
	RenderingServer.force_draw(false)
	var submitted := Time.get_ticks_usec()
	var visible := []
	var valid := true
	for i in views.size():
		var view := views[i]
		# Read back once during loading to account for queued work.
		var image := view.get_texture().get_image()
		var calls := view.get_render_info(Viewport.RENDER_INFO_TYPE_VISIBLE,Viewport.RENDER_INFO_DRAW_CALLS_IN_FRAME)
		valid = valid and image!=null and not image.is_empty() and calls>0
		visible.append(calls)
		view.render_target_update_mode = previous[i]
	var end := Time.get_ticks_usec()
	return {"total_us":end-begin,"draw_us":submitted-begin,"readback_us":end-submitted,
		"visible_draws":visible} if valid else {}
