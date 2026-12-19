import bpy, math, time
from mathutils import Vector
B="base/human-base-meshes-bundle-v1.4.1/human_base_meshes_bundle.blend"
def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)
def append(*names):
    with bpy.data.libraries.load(B, link=False) as (src,dst):
        dst.objects=[n for n in src.objects if n in names]
    out=[]
    for o in dst.objects:
        bpy.context.scene.collection.objects.link(o); out.append(o)
    return {o.name:o for o in out}
def gpu():
    s=bpy.context.scene; s.render.engine='CYCLES'
    p=bpy.context.preferences.addons['cycles'].preferences
    try:
        p.compute_device_type='METAL'; p.get_devices()
        for d in p.devices: d.use=True
        s.cycles.device='GPU'
    except Exception as e: print('cpu',e)
def studio(samples=48,bg=(0.9,0.92,0.95),strength=.55):
    s=bpy.context.scene; gpu()
    s.cycles.samples=samples; s.cycles.use_denoising=True
    w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True
    w.node_tree.nodes['Background'].inputs[0].default_value=(*bg,1); w.node_tree.nodes['Background'].inputs[1].default_value=strength
    for loc,size,e in [((2.2,-2.6,3.2),1.6,140),((-2.6,-1.6,1.8),2.2,45),((0.5,2.8,2.8),1.2,90)]:
        l=bpy.data.lights.new('k','AREA'); l.size=size; l.energy=e; o=bpy.data.objects.new('k',l); s.collection.objects.link(o)
        o.location=loc; o.rotation_euler=(Vector((0,0,1.2))-o.location).to_track_quat('-Z','Y').to_euler()
    s.view_settings.view_transform='AgX'
def shot(path,at,frm,size=(500,600),lens=85):
    s=bpy.context.scene
    c=bpy.data.cameras.new('c'); c.lens=lens; o=bpy.data.objects.new('c',c); s.collection.objects.link(o)
    o.location=frm; o.rotation_euler=(Vector(at)-Vector(frm)).to_track_quat('-Z','Y').to_euler(); s.camera=o
    s.render.resolution_x,s.render.resolution_y=size; s.render.resolution_percentage=100; s.render.filepath=path; s.render.image_settings.file_format='PNG'
    t=time.time(); bpy.ops.render.render(write_still=True); print('render',path,round(time.time()-t,1))
def skin(o,col=(0.62,0.36,0.25)):
    m=bpy.data.materials.new('s'); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=(*col,1); b.inputs['Roughness'].default_value=.5; pass
    o.data.materials.clear(); o.data.materials.append(m)
