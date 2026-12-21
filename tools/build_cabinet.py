"""Blender background generator. See the cabinet article for the packing command."""
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

# Always start in a separate factory scene. Never open a user's blend file.
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
out = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
out.mkdir(exist_ok=True, parents=True)
scene.render.engine = "CYCLES"
scene.cycles.samples = 12
scene.cycles.max_bounces = 5
scene.cycles.use_denoising = True
scene.render.resolution_x = scene.render.resolution_y = 448
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.use_persistent_data = True
scene.view_settings.view_transform = "AgX"
scene.world = bpy.data.worlds.new("Skylight")
scene.world.color = (.48, .51, .57)

palette = {
    'oak':'d89961', 'edge':'e9b67c', 'inside':'ac6b44', 'walnut':'7e4831',
    'sage':'40847b', 'teal':'2d6863', 'mint':'63a492', 'gold':'f0b74e',
    'cream':'fff0c2', 'red':'c45736', 'pot':'e68049', 'soil':'51352b',
    'leaf':'50955f', 'lime':'94b553', 'pine':'23634d', 'navy':'39516b'
}
materials = {}
for name, code in palette.items():
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = [
        (int(code[j:j+2], 16) / 255) ** 2.2 for j in (0, 2, 4)] + [1]
    mat.diffuse_color = shader.inputs['Base Color'].default_value
    shader.inputs['Roughness'].default_value = .3 if name in ('gold','pot') else .57
    if name == 'gold':
        shader.inputs['Metallic'].default_value = .62
    materials[name] = mat

# Blender coordinates, metres, looking at -Y face. One transform per moving group.
origins = {'body':(0,0,0), 'door':(-.65,-.283,.53),
           'drawer':(0,-.28,.33), 'plant':(.325,-.05,.53)}
roots = {}
for group, origin in origins.items():
    root = bpy.data.objects.new(group,None)
    root.empty_display_size = .09
    scene.collection.objects.link(root)
    root.location = origin
    roots[group] = root

def finish(name, center, color, group, bevel=0, rot=(0,0,0)):
    ob = bpy.context.object
    ob.name = name
    ob.parent = roots[group]
    ob.location = Vector(center) - Vector(origins[group])
    ob.rotation_euler = rot
    ob.data.materials.append(materials[color])
    if bevel:
        mod = ob.modifiers.new('Round edges', 'BEVEL')
        mod.width = bevel
        mod.segments = 2
    return ob

def panel(name,x,y,z,w,d,h,c,group='body',r=.006):
    bpy.ops.mesh.primitive_cube_add(size=1)
    ob = bpy.context.object
    for v in ob.data.vertices:
        v.co.x *= w
        v.co.y *= d
        v.co.z *= h
    finish(name,(x,y,z),c,group,min(r,w*.38,d*.38,h*.38))

def ball(name,xyz,radii,c,group,tilt=0):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=14,ring_count=8)
    for v in bpy.context.object.data.vertices:
        for i in range(3):
            v.co[i] *= radii[i]
    finish(name,xyz,c,group,rot=(0,tilt,0))

def cone(name,x,y,z,r1,r2,h,c,group='body'):
    bpy.ops.mesh.primitive_cone_add(vertices=24,radius1=r1,radius2=r2,depth=h)
    finish(name,(x,y,z),c,group,.004)

for x in (-.557,.557):
    for y in (-.17,.17):
        cone('Foot',x,y,.082,.042,.065,.164,'walnut')
        cone('Ferrule',x,y,.025,.046,.05,.036,'gold')
panel('Plinth',0,0,.18,1.36,.52,.065,'oak',r=.014)
panel('Back',0,.25,.82,1.3,.04,1.26,'inside')
for x in (-.642,.642):
    panel('Side',x,0,.82,.066,.52,1.26,'oak')
panel('Top',0,0,1.48,1.4,.56,.086,'edge',r=.021)
panel('Cornice',0,0,1.427,1.345,.519,.03,'inside')
panel('Long shelf',0,0,.5,1.235,.52,.06,'edge')
panel('Divider',0,0,.977,.045,.52,.894,'oak')
panel('Upper shelf',.317,0,.95,.596,.50,.045,'edge')
# A row of cloth-bound books on the open shelf.
for i,color in enumerate(('red','cream','navy','mint','gold')):
    x = .103 + .085*i
    height = (.311,.36,.325,.29,.33)[i]
    panel('Spine',x,-.033,.973+height/2,.082,.29,height,color)
    for z in (1.017,1.04):
        panel('Foil',x,-.18,z,.077,.006,.008,'cream')
# Two small boxes above an unoccupied area, inside the left bay.
panel('Inner shelf',-.316,0,1.04,.59,.49,.041,'edge')
for i,color in enumerate(('cream','red')):
    panel('Keepsake',-.32,-.01,1.11+i*.098,.40,.29,.095,color,r=.012)
    panel('Label',-.32,-.157,1.11+i*.098,.13,.008,.034,'gold')

panel('Door slab',-.325,-.283,.966,.65,.042,.912,'teal','door',.012)
panel('Inset',-.325,-.309,.966,.565,.015,.828,'sage','door')
for i in range(9):
    panel('Flute',-.565+.06*i,-.32,.966,.022,.01,.735,'mint','door')
for z in (.64,1.29):
    cone('Hinge',-.65,-.282,z,.016,.016,.085,'gold','door')
ball('Pull',(-.081,-.355,.966),(.037,.041,.037),'gold','door')
panel('Drawer face',0,-.282,.34,1.311,.042,.24,'sage','drawer',.012)
panel('Drawer inset',0,-.308,.34,1.22,.014,.16,'teal','drawer')
panel('Tray floor',0,-.03,.252,1.18,.44,.032,'inside','drawer')
panel('Tray back',0,.18,.335,1.18,.028,.182,'oak','drawer')
for x in (-.575,.575):
    panel('Tray side',x,-.04,.335,.033,.427,.182,'edge','drawer')
for x in (-.34,.34):
    ball('Drawer pull',(x,-.346,.34),(.038,.037,.038),'gold','drawer')
panel('Notebook',-.285,-.135,.322,.325,.174,.105,'cream','drawer')
panel('Notebook cover',-.285,-.135,.384,.337,.184,.015,'red','drawer')
x,y,_ = origins['plant']
cone('Pot',x,y,.60,.072,.10,.14,'pot','plant')
cone('Rim',x,y,.666,.107,.107,.032,'cream','plant')
cone('Soil',x,y,.682,.092,.092,.008,'soil','plant')
for i,(dx,dz,angle,c) in enumerate([(-.067,.733,-.95,'leaf'),(.064,.752,.82,'pine'),
                                   (-.021,.779,-.25,'pine'),(.012,.746,.16,'lime'),
                                   (.079,.705,1.27,'leaf'),(-.064,.714,-1.18,'lime')]):
    ball('Leaf',(x+dx,y+.046-i*.018,dz),(.038,.029,.097),c,'plant',angle)

# Export the exact evaluated mesh once, with vertices in each group's local frame.
bpy.context.view_layer.update()
graph = bpy.context.evaluated_depsgraph_get()
parts = []
for ob in scene.objects:
    if ob.type != 'MESH':
        continue
    mesh = ob.evaluated_get(graph).data
    mesh.calc_loop_triangles()
    xyz = [round(n,5) for v in mesh.vertices for n in (ob.matrix_local @ v.co)]
    ids = [k for t in mesh.loop_triangles for k in t.vertices]
    parts.append([ob.parent.name,ob.data.materials[0].name,xyz,ids])
data = dict(palette=palette,origins=origins,parts=parts)
(out/'mesh.js').write_text('const cabinetMesh='+json.dumps(data,separators=(',',':'))+';\n')

def aim(obj,point):
    obj.rotation_euler = (Vector(point)-obj.location).to_track_quat('-Z','Y').to_euler()

for name,loc,power,size in [('Key',(-2.6,-3.0,4.15),340,2.5),('Rim',(2,1.7,3.5),165,2)]:
    bpy.ops.object.light_add(type='AREA',location=loc)
    light = bpy.context.object
    light.name = name
    light.data.energy,light.data.size = power,size
    aim(light,(0,0,.76))
bpy.ops.object.camera_add()
cam = scene.camera = bpy.context.object
cam.data.type = 'ORTHO'
cam.data.ortho_scale = 2.36

def pose(view,door,drawer,slot):
    target = Vector((0,-.15,.74))
    a,e = math.radians(view),math.radians(15)
    cam.location = target + 5*Vector((math.sin(a)*math.cos(e),-math.cos(a)*math.cos(e),math.sin(e)))
    aim(cam,target)
    roots['door'].rotation_euler.z = -math.radians(door)
    roots['drawer'].location.y = -.28 - drawer/100
    roots['plant'].location.x = -.325 if slot else .325
    bpy.context.view_layer.update()

pose(30,100,28,0)
scene.render.filepath = "//frames/"
# The factory Shading workspace remembers the local home directory.
for screen in bpy.data.screens:
    for area in screen.areas:
        for space in area.spaces:
            if space.type == 'FILE_BROWSER' and space.params:
                # Blender serializes the entire buffer, including bytes past the NUL.
                space.params.directory = b"/" * len(space.params.directory)
                space.params.directory = b"//"
bpy.ops.wm.save_as_mainfile(filepath=str(out/'cabinet.blend'),compress=True)
for view in (30,0,-30,60):
    for slot in (0,1):
        for door in (100,50,0):
            for drawer in (28,14,0):
                pose(view,door,drawer,slot)
                scene.render.filepath = str(out/f'{view}_{slot}_{door}_{drawer}.png')
                bpy.ops.render.render(write_still=True)
                if '--sample' in sys.argv:
                    sys.exit(0)
