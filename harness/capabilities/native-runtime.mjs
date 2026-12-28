// Only change live instances. Never mutate a shared mesh, material or prefab asset.
export function godot(actor, jobs, indent, hasReady, viewport, tuning, speed) {
  const body=[];
  const emit=(tool,rows)=>{if(jobs.includes(tool))body.push(...rows)};
  emit('dynamics', actor==='CharacterBody3D' ?
    ['floor_snap_length = '+tuning.snap,'ga_hits.append(["snap", floor_snap_length])'] :
    ['continuous_cd = true','ga_hits.append(["ccd", continuous_cd])']);
  if(tuning.speed!=null)body.push('self.'+speed+' = '+tuning.speed,'ga_hits.append(["speed", self.'+speed+'])');
  emit('director',[
    'var ga_lens := '+viewport+'.get_camera_3d()',
    'if ga_lens != null:',
    '\tif ga_lens.projection == Camera3D.PROJECTION_ORTHOGONAL:',
    '\t\tga_lens.size = '+tuning.size,'\t\tga_hits.append(["size", ga_lens.size])',
    '\telse:', '\t\tga_lens.fov = '+tuning.fov,'\t\tga_hits.append(["fov", ga_lens.fov])']);
  emit('weather',[
    'var ga_scene := '+(viewport==='get_viewport()'?'get_tree().current_scene':viewport)+'',
    'if ga_scene != null:',
    '\tfor ga_sun in ga_scene.find_children("*", "DirectionalLight3D", true, false):',
    '\t\tga_sun.light_energy = '+tuning.sun,'\t\tga_hits.append(["sun", ga_sun.light_energy])']);
  emit('atelier',[
    'for ga_part in find_children("*", "MeshInstance3D", true, false):',
    '\tif ga_part.mesh == null or ga_part.mesh.get_surface_count() == 0:','\t\tcontinue',
    '\tvar ga_base: Material = ga_part.get_active_material(0)',
    '\tif ga_base != null and not ga_base is StandardMaterial3D:', '\t\tcontinue',
    '\tvar ga_finish := StandardMaterial3D.new()',
    '\tif ga_base != null:', '\t\tga_finish = ga_base.duplicate() as StandardMaterial3D',
    '\tga_finish.albedo_color = Color("'+tuning.tint+'")',
    '\tif ga_part.material_override != null:', '\t\tga_part.material_override = ga_finish',
    '\telse:', '\t\tga_part.set_surface_override_material(0, ga_finish)',
    '\tga_hits.append(["color", ga_finish.albedo_color.to_html()])']);
  const call=indent+'_ga_native_apply.call_deferred()\n';
  const rows=['if not is_inside_tree()'+(viewport==='get_viewport()'?'':' or not is_instance_valid('+viewport+')')+':','\treturn','var ga_hits: Array = []',...body,
    'print("GA_NATIVE ", get_path(), " ", JSON.stringify(ga_hits))'];
  return {call:hasReady?call:'',tail:'\n\n'+(hasReady?'':'func _ready() -> void:\n'+call+'\n')+
    'func _ga_native_apply() -> void:\n'+rows.map(x=>indent+x.replaceAll('\t',indent)).join('\n')+'\n'};
}

const channels=tint=>tint.match(/../g).map(x=>parseInt(x,16));

export function unity(job, ref, tuning) {
  const code={
    director:'if (gaTarget.orthographic) gaTarget.orthographicSize = '+(tuning.size/2)+'f; else gaTarget.fieldOfView = '+tuning.fov+'f;',
    dynamics:'gaTarget.collisionDetectionMode = UnityEngine.CollisionDetectionMode.ContinuousSpeculative;',
    weather:'gaTarget.intensity = '+tuning.sun+'f;',
    atelier:`var gaProps = new UnityEngine.MaterialPropertyBlock();
            gaTarget.GetPropertyBlock(gaProps);
            var gaTint = new UnityEngine.Color32(${channels(tuning.tint).join(',')},255);
            gaProps.SetColor("_BaseColor", gaTint);
            gaProps.SetColor("_Color", gaTint);
            gaTarget.SetPropertyBlock(gaProps);`
  };
  const read={director:'(gaTarget.orthographic ? gaTarget.orthographicSize : gaTarget.fieldOfView)',
    dynamics:'gaTarget.collisionDetectionMode',weather:'gaTarget.intensity',atelier:'gaProps.GetColor("_Color")'};
  return `{
        var gaTarget = ${ref};
        if (gaTarget != null) {
            ${code[job]}
            UnityEngine.Debug.Log("GA_NATIVE ${job} " + ${read[job]}, this);
        }
    }`;
}

export const unrealTypes=tuning=>({
  UCameraComponent:['director','Camera/CameraComponent.h','SetFieldOfView('+tuning.fov+')'],
  UStaticMeshComponent:['dynamics','Components/StaticMeshComponent.h','SetUseCCD(true)'],
  UCapsuleComponent:['dynamics','Components/CapsuleComponent.h','SetUseCCD(true)'],
  UPointLightComponent:['weather','Components/PointLightComponent.h','SetIntensity(1500.f)'],
  UDirectionalLightComponent:['weather','Components/DirectionalLightComponent.h','SetIntensity('+tuning.sun+')'],
  USkeletalMeshComponent:['atelier','Components/SkeletalMeshComponent.h','SetVectorParameterValueOnMaterials(TEXT("BaseColor"), FVector('+channels(tuning.tint).map(v=>(v/255).toFixed(6)).join(', ')+'))']
});
