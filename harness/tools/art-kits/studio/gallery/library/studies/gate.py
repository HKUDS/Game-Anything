"""Render with Blender 5 in background mode, -P gate.py -- fresh.png 3840 64."""
import bpy as b, sys, random as r
from math import *
from mathutils import Vector
from pathlib import Path
output = Path(sys.argv[-3]).resolve()
if output.suffix != ".png" or output.exists() or output.is_symlink():
    raise ValueError("Choose a new PNG destination")
r.seed(45)
u=r.uniform
b.ops.wm.read_factory_settings(use_empty=True)
sc=b.context.scene
sc.render.engine='CYCLES'
sc.cycles.samples=int(sys.argv[-1])
sc.cycles.use_denoising=True
sc.cycles.max_bounces=4
sc.cycles.adaptive_threshold=.04
sc.render.resolution_x=int(sys.argv[-2])
sc.render.resolution_y=sc.render.resolution_x*9//16
sc.world=b.data.worlds.new('Sky')
sc.world.color=(.83,1.07,1.43)
sc.view_settings.exposure=.45
sc.view_settings.look='AgX - Medium High Contrast'
def material(name,colors,stretch,metal=0):
    mat=b.data.materials.new(name)
    mat.use_nodes=True
    nt=mat.node_tree
    bs=nt.nodes.get('Principled BSDF')
    bs.inputs['Metallic'].default_value=metal
    def node(kind,*args):
        a=nt.nodes.new('ShaderNode'+kind)
        for i,v in enumerate(args):
            if hasattr(v,'node'):nt.links.new(v,a.inputs[i])
            elif v is not None:a.inputs[i].default_value=v
        return a
    v=node('TexCoord').outputs['Object']
    w=node('VectorMath',v,stretch)
    w.operation='MULTIPLY'
    def noise(p,f):
        n=node('TexNoise',p)
        for key,val in [('Scale',f),('Detail',7),('Roughness',.69),('Distortion',.32)]:n.inputs[key].default_value=val
        return n.outputs[0]
    def ramp(p,entries):
        n=node('ValToRGB',p)
        el=n.color_ramp.elements
        el.remove(el[1])
        for i,(x,c) in enumerate(entries):
            e=el.new(x) if i else el[0]
            e.position=x
            e.color=(*c,1)
        return n.outputs[0]
    a=noise(w.outputs[0],14)
    fine=noise(v,480)
    mix=node('MixRGB',.38,a,fine).outputs[0]
    nt.links.new(ramp(mix,colors),bs.inputs['Base Color'])
    nt.links.new(ramp(mix,[(.405,(.88,)*3),(.6,(.26,)*3)]),bs.inputs['Roughness'])
    bump=node('Bump')
    bump.inputs['Strength'].default_value=.57
    bump.inputs['Distance'].default_value=.0016 if metal else .0036
    nt.links.new(mix,bump.inputs['Height'])
    nt.links.new(bump.outputs[0],bs.inputs['Normal'])
    return mat
red=material('Cinnabar',[(.32,(.013,.003,.001)),(.396,(.066,.024,.009)),(.414,(.12,.006,.002)),(.55,(.33,.019,.009)),(.68,(.48,.045,.011))],(6,3,.42))
brass=material('Cast bronze',[(.31,(.033,.115,.088)),(.41,(.03,.042,.023)),(.46,(.066,.034,.011)),(.56,(.39,.19,.05)),(.68,(.78,.48,.17))],(2,2,2),.88)
dark=material('Oxide',[(.35,(.016,.026,.019)),(.51,(.092,.042,.013)),(.67,(.39,.17,.043))],(2,2,2),.74)
def finish(mat,scale,smooth=True):
    a=b.context.object
    a.scale=scale
    b.ops.object.transform_apply(location=False,rotation=False,scale=True)
    a.data.materials.append(mat)
    if smooth:
        for f in a.data.polygons:f.use_smooth=True
    else:
        m=a.modifiers.new('Hand rounded','BEVEL')
        m.width=.003
        m.segments=4
        m.harden_normals=True
    return a
def box(x,y,z,w,d,h,mat=red):
    b.ops.mesh.primitive_cube_add(location=(x,y,z))
    return finish(mat,(w/2,d/2,h/2),False)
def egg(x,y,z,w,d,h,mat=brass):
    import bmesh
    bm=bmesh.new()
    bmesh.ops.create_uvsphere(bm,u_segments=36,v_segments=20,radius=1)
    bmesh.ops.scale(bm,vec=Vector((w,d,h)),verts=list(bm.verts))
    m=b.data.meshes.new('Relief')
    bm.to_mesh(m)
    bm.free()
    m.materials.append(mat)
    for f in m.polygons:f.use_smooth=True
    a=b.data.objects.new('Relief',m)
    sc.collection.objects.link(a)
    a.location=(x,y,z)
    return a
def ring(x,y,z,R,t,mat=brass,angle=0):
    b.ops.mesh.primitive_torus_add(location=(x,y,z),rotation=(pi/2+angle,0,0),major_radius=R,minor_radius=t,major_segments=112,minor_segments=20)
    return finish(mat,(1,1,1))
box(0,.18,0,8,.16,5,dark)
for s in [-1,1]:
    for i in range(8):
        box(s*(.135+i*.26),.05+u(0,.002),u(-.2,.2),.259,.1,4)
    box(s*.036,-.012,0,.059,.035,4)
    for i in range(5):
        for j in [-2,-1,0,1,2]:
            if not i and not j:continue
            x=s*(.259+i*.422)
            z=j*.432+.045
            ring(x,0,z,.043,.005,dark)
            egg(x,0,z,.042,.033,.042)
    x=s*.239
    z=.045
    egg(x,0,z,.157,.022,.157,dark)
    for R,y,t in [(.151,-.009,.004),(.126,-.018,.005),(.108,-.023,.003),(.071,-.032,.007),(.053,-.041,.005)]:
        ring(x,y,z,R,t)
    for n,rad,l,w,y in [(24,.136,.022,.011,-.01),(16,.09,.034,.017,-.023),(12,.048,.024,.012,-.034)]:
        for k in range(n):
            a=tau*k/n
            p=egg(x+sin(a)*rad,y,z+cos(a)*rad,w,.013,l)
            p.rotation_euler.y=a
    for j in range(48):
        a=tau*j/48
        egg(x+.117*sin(a),-.018,z+.117*cos(a),.006,.006,.006)
    egg(x,-.04,z,.043,.061,.043)
    ring(x,-.086,z-.09,.103,.014,brass,-.4)
    egg(x,-.097,z,.024,.009,.024)
def aim(a,p):
    a.rotation_euler=(Vector(p)-a.location).to_track_quat('-Z','Y').to_euler()
b.ops.object.camera_add(location=(1.06,-1.21,.105))
cam=sc.camera=b.context.object
aim(cam,(.145,0,-.012))
cam.data.lens=52
cam.data.dof.use_dof=True
cam.data.dof.aperture_fstop=4
cam.data.dof.focus_distance=(Vector((.24,-.076,0))-cam.location).length
b.ops.object.light_add(type='SUN',location=(-4,-3,5))
sun=b.context.object
aim(sun,(0,0,0))
sun.data.energy=8
sun.data.angle=.033
sun.data.color=(1,.77,.51)
verts,faces=[],[]
for k in range(31):
    x,z=u(-1.45,.75),u(.15,1.65)
    for i in range(11):
        p=Vector((x+u(-.15,.15),u(-.64,-.45),z+u(-.12,.12)))
        a=u(-2,2)
        if abs(x+.48)<.135 and z<1.24:continue
        faces.append(tuple(range(len(verts),len(verts)+6)))
        for t in range(6):
            X=.029*sin(t*tau/6)
            Z=.086*cos(t*tau/6)
            verts.append(p+Vector((X*cos(a)+Z*sin(a),0,Z*cos(a)-X*sin(a))))
mesh=b.data.meshes.new('Leaves')
mesh.from_pydata(verts,[],faces)
a=b.data.objects.new('Canopy',mesh)
sc.collection.objects.link(a)
a.visible_camera=False
a.visible_glossy=False
sc.render.filepath=str(output)
b.ops.render.render(write_still=True)
