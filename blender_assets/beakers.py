import bpy as b, math as m
from pathlib import Path
root=Path(__file__).resolve().parents[1]
out=root/'assets/models'
out.mkdir(parents=True,exist_ok=True)
b.ops.wm.read_factory_settings(use_empty=True)
def material(name,color,glow=0,alpha=1):
    mat=b.data.materials.new(name)
    mat.use_nodes=True
    p=mat.node_tree.nodes.get('Principled BSDF')
    for k,v in {'Base Color':(*color,1),'Roughness':.48 if alpha==1 else .2,
                'Metallic':0,'Alpha':alpha,'Emission Color':(*color,1),'Emission Strength':glow}.items():
        p.inputs[k].default_value=v
    if alpha<1: mat.surface_render_method='BLENDED'
    return mat
cream=material('mat_primary',(.91,.72,.43))
trim=material('mat_accent',(.14,.5,.41))
glass=material('mat_glass',(.62,.89,.96),0,.24)
juice=material('mat_liquid',(.08,.86,.6),1.25)
ink=material('mat_marks',(1,.97,.84))
pivot=b.data.objects.new('BeakerGarden',None)
b.context.collection.objects.link(pivot)
def finish(mat,name):
    ob=b.context.object
    ob.name=name
    ob.parent=pivot
    ob.data.materials.append(mat)
    for f in ob.data.polygons: f.use_smooth=True
    return ob
def disk(x,y,z,r,h,mat,name,bv=.009):
    b.ops.mesh.primitive_cylinder_add(vertices=48,radius=r,depth=h,location=(x,y,z+h/2))
    ob=finish(mat,name)
    mod=ob.modifiers.new('Fillet','BEVEL')
    mod.width=bv
    mod.segments=4
    ob.modifiers.new('Normals','WEIGHTED_NORMAL')
def ring(x,y,z,r,t,mat):
    b.ops.mesh.primitive_torus_add(major_radius=r,minor_radius=t,major_segments=48,minor_segments=10,location=(x,y,z))
    finish(mat,'Rim')
disk(0,0,0,.46,.066,cream,'Porcelain',.024)
ring(0,0,.061,.438,.011,trim)
for i,(x,y,r,h) in enumerate([(-.155,.092,.176,.46),(.19,.065,.137,.33),(.018,-.213,.105,.245)]):
    z=.066
    disk(x,y,z,r,.023,trim,'Foot')
    b.ops.mesh.primitive_cylinder_add(vertices=48,radius=r,depth=h,end_fill_type='NOTHING',location=(x,y,z+h/2))
    wall=finish(glass,'OpenGlass')
    wall.data.materials[0].use_backface_culling=False
    ring(x,y,z+h,r,.011,ink)
    top=z+.60*h
    disk(x,y,z+.023,r-.009,top-z-.023,juice,'Solution')
    ring(x,y,top-.003,r-.015,.006,juice)
    for j in range(4):
        b.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=8,location=(x,y-r-.002,z+h*(.32+.15*j)))
        finish(ink,'Scale').scale=(r*(.32 if j%2==0 else .18),.004,.005)
    for j in range(3):
        b.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=8,radius=.009+.003*j,location=(x+r*.38*m.cos(j*3),y+r*.36*m.sin(j*3),top+.026+j*.034))
        finish(juice,'Pearl')
b.context.scene.unit_settings.system='METRIC'
b.ops.wm.save_as_mainfile(filepath=str(root/'blender_assets/beakers.blend'))
b.ops.export_scene.gltf(filepath=str(out/'beakers.glb'),export_format='GLB',export_yup=True,export_apply=True,export_materials='EXPORT')
