"""Build the shared living-room set and the orthographic Cycles background in Blender."""
import base64
import math
import json
import random
import struct
import sys
from pathlib import Path
import bpy
from mathutils import Vector

out = Path(sys.argv[sys.argv.index('--')+1])
out.mkdir(exist_ok=True,parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 32
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 6
scene.render.resolution_x, scene.render.resolution_y = 1600, 1280
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.world = bpy.data.worlds.new('Sky')
scene.world.color = (.60,.69,.85)
rand = random.Random(9)
pi = math.pi
materials={}
groups={}
layer='room'
# The free-placement page reuses the indexed meshes in set.js.
starts={}
def mark(name):
    starts[name]=len(groups['room'])

oak='C57D49'
light='EEB575'
dark='783F2C'
ivory='FFF0CA'
teal='27766A'
honey='F2AD37'
rose='D95339'
sea='81C6AF'
blue='325675'
green='5A9A56'
yellow='FFE892'
ink='37242A'
colors=[rose,blue,sea,honey,ivory,teal]

def finish(x,y,z,c,rot):
    ob=bpy.context.object
    if c not in materials:
        mat=bpy.data.materials.new(c)
        mat.use_nodes=True
        bs=mat.node_tree.nodes.get('Principled BSDF')
        col=[(int(c[i:i+2],16)/255)**2.2 for i in (0,2,4)]+[1]
        bs.inputs['Base Color'].default_value=col
        mat.diffuse_color=col
        if c in ('FFF4BB','BDEDF4'):
            bs.inputs['Emission Color'].default_value=col
            bs.inputs['Emission Strength'].default_value=1.5
        materials[c]=mat
    ob.location=(x,y,z)
    ob.rotation_euler=rot
    ob.data.materials.append(materials[c])
    ob.name=layer
    groups.setdefault(layer,[]).append(ob)
    return ob

def box(x,y,z,w,d,h,c,b=.012,rot=(0,0,0)):
    bpy.ops.mesh.primitive_cube_add(size=1)
    for p in bpy.context.object.data.vertices:
        p.co.x*=w
        p.co.y*=d
        p.co.z*=h
    ob=finish(x,y,z,c,rot)
    if b:
        mod=ob.modifiers.new('Edge','BEVEL')
        mod.width=min(b,min(w,d,h)*.48)
        mod.segments=4 if b>.06 else 1
    return ob

def ball(x,y,z,w,d,h,c,rot=(0,0,0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=10)
    for p in bpy.context.object.data.vertices:
        p.co.x*=w
        p.co.y*=d
        p.co.z*=h
    for f in bpy.context.object.data.polygons:
        f.use_smooth=True
    return finish(x,y,z,c,rot)

def cyl(x,y,z,r,h,c,r2=None,rot=(0,0,0)):
    bpy.ops.mesh.primitive_cone_add(vertices=24,radius1=r,radius2=r if r2 is None else r2,depth=h)
    return finish(x,y,z,c,rot)

def plant(x,y,z,k,pot=ivory):
    cyl(x,y,z+.2*k,.16*k,.40*k,pot,.245*k)
    cyl(x,y,z+.37*k,.26*k,.085*k,pot)
    cyl(x,y,z+.414*k,.22*k,.015*k,dark)
    for i in range(12):
        a=i*2.4
        r=(.14+.033*(i%3))*k
        dz=(.61+.107*(i%4))*k
        ball(x+r*math.cos(a),y+r*math.sin(a),z+dz,.125*k,.065*k,.325*k,
             [teal,green,'9FC452','387D4F'][i%4],(0,.95-.15*(i%4),a))

def books(x,y,z,n):
    for i in range(n):
        h=rand.uniform(.25,.415)
        c=rand.choice(colors)
        box(x+i*.087,y,z+h/2,.083,.238,h,c)
        box(x+i*.087,y-.12,z+.065,.078,.01,.013,ivory,0)

def picture(x,z,w,h):
    box(x,2.69,z,w,.08,h,dark)
    box(x,2.64,z,w-.075,.045,h-.075,ivory)
    box(x,2.61,z,w*.78,.022,h*.75,'F4BE73')
    cyl(x+w*.14,2.584,z+h*.14,.132*w,.018,'FFF4BB',rot=(pi/2,0,0))
    for i,c in enumerate((teal,'679963',blue)):
        ball(x+(.08 if i%2 else -.08)*w,2.575-i*.012,z-(.11+i*.065)*h,.3*w,.018,.123*h,c,(0,.22*(-1)**i,0))

# Floorboards and the two cutaway walls.
box(0,0,-.153,7.35,5.77,.26,'995C3E',.055)
for j in range(16):
    end=-3.6
    while end<3.599:
        x=end
        end=min(3.6,x+(2.4 if x> -3.6 else 2.4-.7*(j%3)))
        box((x+end)/2,-2.625+.35*j,-.022,end-x-.004,.347,.044,
            rand.choice(['DEA16A','EEB97C','E9AD6C','E7AE79']),.004)
box(0,2.81,1.66,7.35,.16,3.32,'A7CEBD')
box(-3.62,0,1.66,.16,5.64,3.32,'FFE0AF')
for z,h in ((.105,.21),(3.33,.08)):
    box(-3.52,0,z,.12,5.65,h,oak)
    box(0,2.70,z,7.28,.11,h,oak)
for x,y in [(-3.6,-2.77),(-3.53,2.73),(3.58,2.8)]:
    box(x,y,1.66,.18,.18,3.35,oak)
# Window, view and curtain folds.
box(-3.50,.06,1.98,.14,3.25,2.1,oak)
box(-3.41,.06,1.98,.06,3.07,1.92,'BDEDF4')
for i in range(16):
    y=-1.30+i*.18
    ball(-3.359,y,1.23+.12*math.sin(i*.65),.03,.165,.34+(i%3)*.06,['8FB87B','B1D26B','549268'][i%3])
for y in [-1.48,-.46,.56,1.59]:
    box(-3.31,y,1.98,.09,.07,2.02,ivory)
for z in [1,2.26,2.95]:
    box(-3.31,.06,z,.09,3.2,.065,ivory)
box(-3.34,.06,.95,.44,3.61,.115,light)
box(-3.24,.06,3.11,.09,3.97,.07,dark)
for side in (-1,1):
    for j in range(6):
        y=side*(1.22+.115*j)+.06
        box(-3.19+(j%2)*.065,y,1.99,.125,.18,2.17,('E8824E','F8A15D')[j%2],.06)
    box(-3.135,side*1.505+.06,1.59,.17,.77,.085,ivory,.035)
# Framed pictures, wall clock and arched door motif.
picture(-1.22,2.22,1.28,1.06)
picture(-.11,2.08,.62,.81)
for r,y,c in [(.36,2.65,dark),(.31,2.59,ivory)]:
    cyl(.99,y,2.72,r,.075,c,rot=(pi/2,0,0))
box(.99,2.535,2.815,.025,.026,.2,dark)
box(1.065,2.531,2.675,.17,.026,.025,dark,.01,(0,.6,0))
box(2.57,2.68,1.2,1.36,.16,2.4,dark,.045)
box(2.57,2.58,1.16,1.20,.08,2.32,teal)
for j in range(5):
    box(2.09+j*.24,2.527,1.14,.232,.053,2.24,'40947F')
cyl(2.57,2.484,1.76,.345,.08,light,rot=(pi/2,0,0))
cyl(2.57,2.424,1.76,.278,.048,'BDEDF4',rot=(pi/2,0,0))
box(2.57,2.39,1.76,.035,.03,.56,ivory)
box(2.57,2.39,1.76,.55,.03,.035,ivory)
ball(2.16,2.426,.98,.078,.1,.078,honey)
box(2.58,2.13,.022,1.39,.67,.04,'95644C',.02)
box(2.58,2.13,.044,1.25,.54,.012,'F2B24F',.005)
mark('shelf')
# Open shelf, plants and reading light.
for x in (.45,1.62):
    box(x,2.365,1,.075,.54,1.98,oak)
for z in (.15,.72,1.29,1.88):
    box(1.035,2.36,z,1.26,.56,.074,light)
books(.58,2.31,.758,9)
books(.6,2.31,1.328,5)
plant(1.32,2.28,1.33,.415,rose)
plant(.81,2.33,1.916,.74)
for x in (.77,1.31):
    box(x,2.32,.36,.49,.41,.33,'D69047',.038)
    box(x,2.108,.4,.16,.022,.04,dark)
mark('lamp')
cyl(-2.91,1.89,.054,.294,.108,dark)
cyl(-2.91,1.89,1.05,.037,2.1,oak)
cyl(-2.91,1.89,2.13,.435,.51,'FFF4BB',.257)
ball(-2.91,1.89,2.405,.062,.062,.068,honey)
mark('sofa')
# Sofa is designed around the seat contact plane at .525 m.
for x in (-2.27,.07):
    for y in (1.31,2.15):
        cyl(x,y,.13,.075,.26,dark,.11)
box(-1.10,1.81,.285,2.86,1.31,.32,'BD5935',.12)
box(-1.10,2.26,.785,2.87,.35,1.05,'DE7147',.152)
for x in (-1.71,-.49):
    box(x,2.126,.863,1.205,.34,.96,'F68E5D',.155,(-.13,0,0))
    box(x,1.55,.424,1.205,.95,.202,'FFAB6C',.096)
for x in (-2.406,.206):
    box(x,1.781,.647,.34,1.39,.667,'E97D4D',.16)
for x,c,a in [(-2.01,ivory,-.19),(-.12,'FFD052',.22)]:
    box(x,1.734,.864,.612,.313,.651,c,.155,(-.28,a,.04))
    ball(x,1.558,.9,.078,.035,.078,rose)
mark('rug')
# Woven rug with border, diamonds and fringe.
for z,w,d,c in [(.014,4.3,3.33,ivory),(.031,4.13,3.17,teal),(.043,3.93,2.965,'62AB99')]:
    box(-.98,-.735,z,w,d,.016,c,.006)
for j in range(12):
    for y in (-2.08,.61):
        box(-2.8+j*.327,y,.055,.124,.124,.01,ivory,0,(0,0,pi/4))
for i in range(33):
    for y in (-2.43,.956):
        box(-3.04+i*.128,y,.026,.043,.155,.022,ivory)
# Coffee table and tea.
layer='table'
for x in (-1.69,-.31):
    for y in (-.97,-.25):
        cyl(x,y,.336,.054,.57,dark,.083)
box(-1,-.61,.64,1.93,1.03,.138,light,.067)
box(-1.408,-.54,.752,.52,.379,.077,rose,.027,(0,0,.11))
box(-1.408,-.54,.782,.46,.33,.031,ivory,.008,(0,0,.11))
cyl(-.643,-.733,.731,.192,.04,ivory)
cyl(-.643,-.733,.846,.093,.212,blue,.128)
cyl(-.643,-.733,.954,.115,.009,dark)
ball(-.492,-.733,.85,.059,.026,.066,blue)
plant(-.331,-.369,.711,.64,ivory)
layer='room'
mark('plant')
plant(-3.02,-2.12,0,1.55,rose)
# Near divider interrupts the sight line from the doorway.
layer='front'
for x in (1.826,3.274):
    box(x,-1.60,.55,.077,.56,1.1,oak)
for z in (.15,.588,1.073):
    box(2.55,-1.60,z,1.55,.59,.065,light)
books(1.975,-1.659,.621,7)
books(2.611,-1.659,.183,6)
for x,z in [(2.216,.335),(2.919,.78)]:
    box(x,-1.62,z,.53,.445,.297,'DD945A',.03)
    box(x,-1.85,z,.169,.015,.044,dark)
plant(3.02,-1.605,1.108,1.02,'F5BD48')
for i in range(3):
    box(2.214,-1.603,1.148+i*.08,.465,.33,.08,colors[i],.014,(0,0,.15*i))
# Avatar, facing local -Y. Movable groups are transformed at runtime.
layer='torso'
ball(0,0,.507,.229,.168,.139,blue)
cyl(0,0,.718,.252,.372,'FFB52D',.19)
ball(0,0,.876,.194,.161,.112,rose)
ball(.1,-.164,.778,.055,.055,.146,rose,(0,-.38,0))
skin='FFBD8A'
layer='head'
ball(0,.041,1.183,.381,.344,.4,'462936')
ball(0,-.079,1.163,.341,.308,.328,skin)
for side in (-1,1):
    ball(side*.315,-.102,1.133,.075,.066,.078,skin)
    ball(side*.133,-.365,1.165,.028,.025,.047,ink)
    ball(side*.126,-.386,1.188,.01,.008,.012,'FFFFFF')
    ball(side*.192,-.321,1.079,.054,.021,.025,'F38272')
    ball(side*.305,-.184,1.303,.077,.117,.177,'462936')
ball(-.141,-.271,1.409,.224,.126,.115,'542E32',(0,-.495,0))
ball(.168,-.265,1.41,.188,.12,.111,'542E32',(0,.49,0))
ball(0,-.372,1.08,.034,.014,.013,'9B4543')
cyl(0,0,1.496,.387,.179,'ED7234',.348)
ball(0,0,1.565,.342,.345,.157,'FA8645')
ball(0,0,1.743,.096,.097,.101,ivory)
box(.201,-.332,1.499,.091,.038,.093,ivory,.01,(0,0,.55))
for i in (-1,1):
    layer='arm'+str(i)
    ball(.24*i,0,.675,.091,.11,.182,'FFBA38',(0,-i*.19,0))
    ball(.271*i,0,.506,.077,.084,.089,skin)
    layer='thigh'+str(i)
    ball(.112*i,0,.397,.094,.096,.153,blue)
    layer='shin'+str(i)
    ball(.112*i,0,.218,.083,.084,.142,blue)
    ball(.112*i,-.031,.091,.103,.151,.092,'61343A')
    ball(.112*i,-.045,.044,.106,.159,.043,ivory)
# Store evaluated geometry in millimetres. Use identical coordinates for depth and colour.
bpy.context.view_layer.update()
graph=bpy.context.evaluated_depsgraph_get()
data={}
for key,objects in groups.items():
    buffer=bytearray()
    for obj in objects:
        mesh=obj.evaluated_get(graph).data
        mesh.calc_loop_triangles()
        vertices=[round(n*1000) for v in mesh.vertices for n in (obj.matrix_world @ v.co)]
        indices=[v for t in mesh.loop_triangles for v in t.vertices]
        color=obj.data.materials[0].name
        buffer.extend(struct.pack('<HHH',list(materials).index(color),len(vertices),len(indices)))
        buffer.extend(struct.pack('<%dh'%len(vertices),*vertices))
        buffer.extend(struct.pack('<%dH'%len(indices),*indices))
    data[key]=base64.b64encode(buffer).decode()
    if key not in ('room','table','front'):
        for obj in objects:
            obj.hide_render=True
(out/'set.js').write_text('const livingSet='+json.dumps(dict(colors=list(materials),groups=data),separators=(',',':'))+';\n')

def aim(ob,target):
    ob.rotation_euler=(Vector(target)-ob.location).to_track_quat('-Z','Y').to_euler()

for loc,target,power,size,color in [((-2.96,-.59,2.45),(1,-1,0),180,2.4,(1,.82,.58)),
                                    ((2,-4.6,6),(0,0,0),530,4.7,(1,.88,.78)),
                                    ((.25,2,5),(0,1,.5),104,3,(1,.89,.79))]:
    bpy.ops.object.light_add(type='AREA',location=loc)
    light=bpy.context.object
    light.data.energy,light.data.size=power,size
    light.data.color=color
    aim(light,target)
bpy.ops.object.light_add(type='POINT',location=(-2.91,1.89,1.795))
bpy.context.object.data.energy=21
bpy.context.object.data.color=(1,.52,.14)
bpy.context.object.data.shadow_soft_size=.23
bpy.ops.object.camera_add()
cam=scene.camera=bpy.context.object
a,e=map(math.radians,(33,29))
target=Vector((0,0,1.52))
cam.location=target+16*Vector((math.sin(a)*math.cos(e),-math.cos(a)*math.cos(e),math.sin(e)))
aim(cam,target)
cam.data.type='ORTHO'
cam.data.ortho_scale=9.92
if '--free' in sys.argv:
    from mathutils import Matrix
    items={'table':(groups['table'],-1,-.61),'front':(groups['front'],2.55,-1.60)}
    parts={}
    for name,end,x,y in [('shelf','lamp',1.035,2.36),('lamp','sofa',-2.91,1.89),
                         ('sofa','rug',-1.10,1.78),('plant',None,-3.02,-2.12)]:
        bounds=[starts[name],starts[end] if end else len(groups['room'])]
        parts[name]=bounds
        items[name]=(groups['room'][slice(*bounds)],x,y)
    (out/'parts.js').write_text('const roomParts='+json.dumps(parts)+';\n')
    for objects,_,_ in items.values():
        for obj in objects:
            obj.hide_render=True
    for obj in scene.objects:
        if obj.type=='LIGHT' and obj.data.type=='POINT':
            obj.hide_render=True
    scene.render.filepath=str(out/'empty.png')
    bpy.ops.render.render(write_still=True)
    for obj in groups['room']:
        obj.hide_render=True
    scene.cycles.samples=16
    scene.render.resolution_x=scene.render.resolution_y=640
    cam.data.ortho_scale=9.92*640/1600
    # In each 640px square, floor centre projects to (320, 480).
    cam.location.z+=(160*9.92/1600)/math.cos(e)-1.52
    for name,(objects,x,y) in items.items():
        transforms=[o.matrix_world.copy() for o in objects]
        for turn in range(4):
            M=Matrix.Rotation(turn*pi/2,4,'Z') @ Matrix.Translation((-x,-y,0))
            for obj,origin in zip(objects,transforms):
                obj.hide_render=False
                obj.matrix_world=M @ origin
            scene.render.filepath=str(out/f'{name}-{turn}.png')
            bpy.ops.render.render(write_still=True)
            if name=='table':
                for obj in objects[8:11]:
                    obj.hide_render=True
                scene.render.filepath=str(out/f'bare-{turn}.png')
                bpy.ops.render.render(write_still=True)
        for obj in objects:
            obj.hide_render=True
    sys.exit(0)
scene.render.filepath=str(out/'lounge.png')
bpy.ops.render.render(write_still=True)
for obj in groups['front']:
    obj.hide_render=True
scene.render.filepath=str(out/'clear.png')
bpy.ops.render.render(write_still=True)
