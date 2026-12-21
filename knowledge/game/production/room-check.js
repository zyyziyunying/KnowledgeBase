// Two independent inputs. The six keys are interaction roles in the original Home.
const RoomCheck = (() => {
  const clone = value => JSON.parse(JSON.stringify(value));
  const plans = {
    living:{name:'南窗客厅',limit:Furnish.limit,entry:Furnish.entry,spawn:Furnish.spawn,
      initial:Furnish.initial,block:[-.78,.48]},
    reading:{name:'林间阅览室',limit:[-3,-2.95,3.15,2.85],entry:[-.25,1.85,.89,2.85],
      spawn:{x:.24,y:-2.1,heading:.15},block:[-.8,.75],
      initial:{sofa:[-2.1,.75,1],table:[.62,.64,1],shelf:[1.84,2.33],
        front:[1.59,-2.31,2],plant:[-2.32,-1.93],lamp:[2.46,.45]}}
  };
  const sets = {
    oak:{name:'暖橡木',spec:Furnish.spec},
    cane:{name:'青藤编',spec:{
      sofa:{name:'藤椅',verb:'坐下',w:1.24,d:.90,duration:5,seat:{offsets:[0],stand:.89,depth:.29}},
      table:{name:'茶车',verb:'喝茶',w:1.26,d:.74,duration:3.3},
      shelf:{name:'窄书橱',verb:'读书',w:.96,d:.48,duration:4.4},
      front:{name:'报刊架',verb:'翻杂志',w:1.08,d:.46,duration:3.8},
      plant:{name:'琴叶榕',verb:'浇水',w:.8,d:.8,duration:2.6},
      lamp:{name:'纸灯',verb:'开关灯',w:.62,d:.62,duration:1.6}
    }}
  };
  function source(plan, set) {
    const {limit,entry,spawn,initial,block}=plans[plan];
    return clone({key:plan+'/'+set,limit,entry,spawn,initial,block,spec:sets[set].spec});
  }

  // Check the published layout only. A blocked player edit is legal.
  function compile(input) {
    const data=clone(input);
    const {spec,initial,limit,entry,spawn,block}=data;
    const tuple=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(Number.isFinite);
    const box=a=>tuple(a,4)&&a[0]<a[2]&&a[1]<a[3];
    if(!box(limit)||!box(entry)||!tuple(block,2)||!tuple([spawn?.x,spawn?.y,spawn?.heading],3))
      throw Error('平面或出生点格式无效');
    if(entry[0]<limit[0]||entry[1]<limit[1]||entry[2]>limit[2]||entry[3]>limit[3])
      throw Error('入口超出房间边界');
    if(typeof data.key!=='string'||!data.key.trim())throw Error('缺少房间与套装标识');
    const ids=Object.keys(Furnish.spec);
    for(const obj of [spec,initial]){
      if(!obj||Object.keys(obj).length!==ids.length||ids.some(k=>!Object.hasOwn(obj,k)))
        throw Error('六个家具角色必须一一对应');
    }
    for(const id of ids){
      const f=spec[id], pos=initial[id];
      if(!f||![f.w,f.d,f.duration].every(n=>Number.isFinite(n)&&n>0)||!f.name||!f.verb||
          !(tuple(pos,2)||tuple(pos,3)&&[0,1,2,3].includes(pos[2]))||Boolean(f.seat)!==(id==='sofa'))
        throw Error(id+' 家具定义或朝向无效');
    }
    const {seat,w,d}=spec.sofa;
    if(!Array.isArray(seat.offsets)||!seat.offsets.length||
        !seat.offsets.every(x=>Number.isFinite(x)&&Math.abs(x)<w/2)||
        !Number.isFinite(seat.depth)||Math.abs(seat.depth)>=d/2)throw Error('sofa 坐点超出坐垫');
    if(!Number.isFinite(seat.stand)||seat.stand<=d/2+Furnish.radius)throw Error('sofa 站位侵入占地');
    const room=Furnish.createRoom(data), home=new room.Home();
    for(const id of ids){
      const problem=home.check(home.layout[id]);
      if(problem)throw Error(id+' '+problem);
    }
    if(!home.nav.walkable(home.person))throw Error('出生点不可走');
    const unreachable=ids.filter(id=>!home.nav.plan(home.person,room.affordances(home.layout[id])));
    if(unreachable.length)throw Error('初始布局无法使用 '+unreachable.join(', '));
    home.command('sofa');
    const obstacle={...home.layout.table,x:block[0],y:block[1]};
    const error=home.move(obstacle);
    if(error)throw Error('受阻样本 '+error);
    if(home.phase!=='blocked')throw Error('受阻样本仍能落座');
    return {room,obstacle,key:data.key};
  }

  function start(pack){
    const h=new pack.room.Home();
    h.move(pack.obstacle);
    h.command('sofa');
    return h;
  }
  // Use the same records for manual sessions and deterministic tests.
  function session(pack,hints){
    const home=start(pack), initial=home.layout;
    const events=[];
    let result=null, deferred=null;
    // Moving a seat during the sit animation only commits once the actor stands up.
    function syncMove(ms){
      if(deferred&&!home.pending){
        deferred.changed=true;
        deferred.appliedAt=ms;
        deferred=null;
      }
    }
    function finish(ms,reason){
      if(result)return result;
      syncMove(ms);
      const changes=Object.keys(initial).filter(id=>{
        const a=initial[id],b=home.layout[id];
        return Math.hypot(a.x-b.x,a.y-b.y)>=1e-6||a.q!==b.q;
      });
      result={room:pack.key,hints,reason,ms,first:events[0]?.kind??null,
        firstMove:events.find(e=>e.changed)?.appliedAt??null,changes,events};
      return result;
    }
    function check(ms){
      if(result)return result;
      if(ms>=60000)return finish(60000,'超时');
      syncMove(ms);
      if(home.action==='sofa'&&home.phase==='use'&&home.person.sit===1)return finish(ms,'坐稳');
      return result;
    }
    function act(ms,kind,value,via='场景'){
      if(check(ms))return;
      const before=home.layout;
      let error='';
      if(home.pending)error='正在起身，请稍候';
      else if(kind==='使用')home.command(value);
      else if(kind==='撤销'){
        if(!home.history.length)error='没有可撤销的搬动';
        else error=home.move(home.history.at(-1),true);
      }else if(kind==='搬动')error=home.move(value);
      else if(kind==='点地')error='本轮只操作家具。';
      else throw Error('未知操作');
      const changed=before!==home.layout;
      const event={ms,kind,via,value,error,changed,appliedAt:changed?ms:null,
        phase:home.phase,target:home.action};
      events.push(event);
      if(home.pending&&!error)deferred=event;
      return error;
    }
    return {home,events,act,check,finish};
  }
  return {plans,sets,source,compile,start,session};
})();
