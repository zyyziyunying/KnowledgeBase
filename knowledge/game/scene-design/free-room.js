// World units are metres. +Y points towards the back wall, heading 0 faces -Y.
const Furnish = (function createRoom(config = {}) {
  const spec=config.spec ?? {
    sofa:{name:'沙发',verb:'坐下',w:2.96,d:1.40,origin:[-1.10,1.78],duration:5,
      seat:{offsets:[0,-.41,.41],stand:1.14,depth:.56}},
    table:{name:'茶几',verb:'喝茶',w:1.94,d:1.04,origin:[-1,-.61],duration:3.3},
    shelf:{name:'书架',verb:'读书',w:1.27,d:.57,origin:[1.035,2.36],duration:4.4},
    front:{name:'矮柜',verb:'翻杂志',w:1.56,d:.60,origin:[2.55,-1.60],duration:3.8},
    plant:{name:'盆栽',verb:'浇水',w:.88,d:.88,origin:[-3.02,-2.12],duration:2.6},
    lamp:{name:'落地灯',verb:'开关灯',w:.84,d:.84,origin:[-2.91,1.89],duration:1.6}
  };
  const initial=config.initial ?? {sofa:[-.78,1.78],table:[-.8,-.61],shelf:[1.34,2.31],
    front:[2.55,-1.60],plant:[-2.66,-2.09],lamp:[-2.69,1.92]};
  const limit=config.limit ?? [-3.12,-2.75,3.51,2.62], entry=config.entry ?? [2,1.64,3.28,2.62];
  const spawn=config.spawn ?? {x:1.08,y:-1.96,heading:.15};
  const radius=.36, rightAngle=Math.PI/2;
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const lerp=(a,b,t)=>a+(b-a)*t;
  const angle=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;
  function startLayout(){
    return Object.fromEntries(Object.entries(initial).map(([id,[x,y,q=0]])=>[id,{id,x,y,q}]));
  }
  function local(f,x,y){
    const [dx,dy]=[[x,y],[-y,x],[-x,-y],[y,-x]][f.q];
    return {x:f.x+dx,y:f.y+dy};
  }
  function rect(f,pad=0){
    const s=spec[f.id],w=(f.q%2?s.d:s.w)/2+pad,d=(f.q%2?s.w:s.d)/2+pad;
    return [f.x-w,f.y-d,f.x+w,f.y+d];
  }
  const inside=(r,p)=>p.x>=r[0]&&p.x<=r[2]&&p.y>=r[1]&&p.y<=r[3];
  const overlaps=(a,b)=>a[2]>b[0]+1e-6&&b[2]>a[0]+1e-6&&a[3]>b[1]+1e-6&&b[3]>a[1]+1e-6;
  function placement(layout,f,person){
    const r=rect(f);
    if(r[0]<limit[0]-1e-6||r[1]<limit[1]-1e-6||r[2]>limit[2]+1e-6||r[3]>limit[3]+1e-6)return '超出房间或碰到窗台';
    if(overlaps(r,entry))return '请给入口留出空间';
    for(const o of Object.values(layout))if(o.id!==f.id&&overlaps(r,rect(o)))return '与'+spec[o.id].name+'重叠';
    if(person&&inside(rect(f,radius),person))return '这里是小人的位置或起身点';
    return '';
  }
  // Intersect a closed segment with the two slabs of each expanded rectangle.
  function clearLine(a,b,blocks){
    for(const [l,d,r,u] of blocks){
      let lo=0,hi=1;
      const dx=b.x-a.x,dy=b.y-a.y;
      if(dx===0){if(a.x<l||a.x>r)continue}
      else{
        lo=Math.max(lo,((dx>0?l:r)-a.x)/dx);
        hi=Math.min(hi,((dx>0?r:l)-a.x)/dx);
      }
      if(dy===0){if(a.y<d||a.y>u)continue}
      else{
        lo=Math.max(lo,((dy>0?d:u)-a.y)/dy);
        hi=Math.min(hi,((dy>0?u:d)-a.y)/dy);
      }
      if(lo<=hi)return false;
    }
    return true;
  }
  function affordances(f){
    const {w,d,seat}=spec[f.id],h=f.q*rightAngle;
    if(seat)return seat.offsets.map(x=>({
      ...local(f,x,-seat.stand),seat:local(f,x,-seat.depth),face:h,penalty:Math.abs(x)*1.2
    }));
    const x=f.id==='table' ? .33 : 0;
    const stand=[{...local(f,x,-d/2-.41),face:h+Math.PI}];
    if(f.id==='lamp'||f.id==='plant'){
      stand.push({...local(f,0,d/2+.41),face:h},
        {...local(f,w/2+.41,0),face:h-rightAngle},{...local(f,-w/2-.41,0),face:h+rightAngle});
    }
    return stand;
  }
  function navigation(layout){
    const blocks=Object.values(layout).map(f=>rect(f,radius));
    const bounds=[limit[0]+radius,limit[1]+radius,limit[2]-radius,limit[3]-radius];
    const walkable=p=>inside(bounds,p)&&!blocks.some(b=>inside(b,p));
    const corners=[];
    for(const [l,d,r,u] of blocks){
      for(const x of [l-.012,r+.012])for(const y of [d-.012,u+.012]){
        if(walkable({x,y}))corners.push({x,y});
      }
    }
    // Visibility graph. The two end points are never snapped to a grid.
    function plan(from,targets){
      const goals=targets.filter(walkable);
      if(!goals.length||!walkable(from))return null;
      const nodes=[{x:from.x,y:from.y},...corners,...goals];
      const dist=nodes.map(()=>Infinity),prev=[],done=new Set();
      dist[0]=0;
      for(;;){
        let i=-1;
        for(let j=0;j<nodes.length;j++)if(!done.has(j)&&dist[j]<(i<0?Infinity:dist[i]))i=j;
        if(i<0)break;
        done.add(i);
        for(let j=1;j<nodes.length;j++){
          if(done.has(j))continue;
          const alt=dist[i]+distance(nodes[i],nodes[j]);
          if(alt<dist[j]&&clearLine(nodes[i],nodes[j],blocks)){dist[j]=alt;prev[j]=i}
        }
      }
      let cost=Infinity,index=-1;
      for(let j=1+corners.length;j<nodes.length;j++){
        const candidate=dist[j]+(nodes[j].penalty||0);
        if(candidate<cost){cost=candidate;index=j}
      }
      if(index===-1)return null;
      const path=[];
      for(let i=index;i!==0;i=prev[i])path.unshift(nodes[i]);
      return {path,goal:nodes[index],distance:dist[index]};
    }
    return {plan,walkable,blocks};
  }

  class Home{
    constructor(){
      this.layout=startLayout();
      this.nav=navigation(this.layout);
      this.person={...spawn,travel:0,weight:0,sit:0};
      this.phase='idle';this.path=[];this.action=null;this.elapsed=0;
      this.auto=false;this.lit=false;this.history=[];this.turn=0;
      this.message='拖动家具来布置客厅，点一下就能让小人去使用。';
    }
    anchor(){
      return this.person.sit>0?this.goal:this.person;
    }
    setPhase(phase){
      this.phase=phase;this.elapsed=0;
      if(phase!=='walk')this.person.weight=0;
    }
    command(target){
      if(this.pending)return;
      if(this.person.sit>0){
        this.next=target;
        this.setPhase('rise');
        this.message='正在起身';
        return;
      }
      this.start(target);
    }
    start(target){
      this.path=[];this.action=target;this.next=null;
      if(!target){
        this.setPhase('idle');this.message='小人已停下，可以点地面让他走过去。';return;
      }
      const f=this.layout[target];
      const goals=f?affordances(f):[target];
      const route=this.nav.plan(this.person,goals);
      if(!route){
        this.setPhase('blocked');
        this.message=f?spec[target].name+'的正面或通道被挡住了。移开障碍会自动重试。':'这里走不到，换个落点或移开家具。';
        return;
      }
      this.goal=route.goal;this.path=route.path;
      this.message='正走向'+(f?spec[target].name:'指定位置')+' · '+route.distance.toFixed(1)+' 米';
      this.setPhase('walk');
    }
    check(f){return placement(this.layout,f,this.anchor())}
    move(f,undo=false){
      if(this.pending)return '正在起身，请稍候';
      const error=this.check(f);
      if(error)return error;
      const old=this.layout[f.id];
      if(distance(old,f)<1e-6&&old.q===f.q)return '';
      if(undo)this.history.pop();
      else{
        this.history.push(old);
        if(this.history.length>50)this.history.shift();
      }
      if(this.person.sit>0&&this.action===f.id){
        this.pending=f;this.next=this.action;this.setPhase('rise');
        this.message='先起身，再搬'+spec[f.id].name+'。';
      }else this.commit(f);
      return '';
    }
    commit(f){
      this.layout={...this.layout,[f.id]:{...f}};
      this.nav=navigation(this.layout);
      if(this.phase==='walk'||this.phase==='blocked'||(this.action===f.id&&this.phase!=='rise'))this.start(this.action);
      else if(this.phase==='idle')this.message='已摆好'+spec[f.id].name+'，可以去使用了。';
    }
    choose(){
      const options=['sofa','table','shelf','lamp','plant','front'];
      for(let i=0;i<options.length;i++){
        const id=options[this.turn++%options.length];
        if(this.nav.plan(this.person,affordances(this.layout[id]))){this.start(id);return}
      }
      this.setPhase('idle');this.message='所有家具都够不到，挪出一条通道吧。';
    }
    tick(dt){
      const p=this.person;
      this.elapsed+=dt;
      if(this.phase==='idle'||this.phase==='blocked'){
        if(this.auto&&this.elapsed>1.15)this.choose();
        return;
      }
      if(this.phase==='walk'){
        const dest=this.path[0],len=distance(p,dest),amount=Math.min(len,dt*1.42);
        if(len>1e-6){
          p.heading=angle(p.heading,Math.atan2(dest.x-p.x,p.y-dest.y),Math.min(1,dt*14));
          p.x=lerp(p.x,dest.x,amount/len);p.y=lerp(p.y,dest.y,amount/len);
          p.travel+=amount;p.weight=Math.min(1,p.weight+dt*7);
        }
        if(len<=amount+1e-6){
          p.x=dest.x;p.y=dest.y;this.path.shift();
          if(!this.path.length){
            if(!this.layout[this.action]){
              this.setPhase('idle');this.action=null;this.message='到了。再点一块地板或一件家具。';
            }else{
              this.setPhase('turn');this.fromHeading=p.heading;
              this.message='到了'+spec[this.action].name+'旁边，正在转身。';
            }
          }
        }
      }else if(this.phase==='turn'){
        const u=Math.min(1,this.elapsed/.36);
        p.heading=angle(this.fromHeading,this.goal.face,u);
        if(u>=1){
          this.setPhase(this.goal.seat?'sit':'use');
          this.message=this.goal.seat?'正在坐下':spec[this.action].verb+'中';
        }
      }else if(this.phase==='sit'||this.phase==='rise'){
        const rising=this.phase==='rise';
        p.sit=Math.max(0,Math.min(1,p.sit+(rising?-1:1)*dt/.74));
        const u=p.sit*p.sit*(3-2*p.sit);
        p.x=lerp(this.goal.x,this.goal.seat.x,u);p.y=lerp(this.goal.y,this.goal.seat.y,u);
        if(p.sit===1&&!rising){
          this.setPhase('use');this.message='坐在'+spec[this.action].name+'上休息。点地面或其他家具就会起身。';
        }else if(p.sit===0&&rising){
          if(this.pending){this.commit(this.pending);this.pending=null}
          this.start(this.next);
        }
      }else if(this.phase==='use'){
        if(this.action==='lamp'&&this.elapsed>=.72&&this.elapsed-dt<.72){
          this.lit=!this.lit;this.message=this.lit?'灯亮了。':'灯关了。';
        }
        if(this.elapsed>=spec[this.action].duration&&(this.action!=='sofa'||this.auto)){
          if(this.action==='sofa')this.command(null);
          else{
            this.message=spec[this.action].verb+'完成。';this.action=null;this.setPhase('idle');
          }
        }
      }
    }
  }
  return {createRoom,spawn,Home,spec,initial,placement,limit,entry,radius,rect,local,inside,clearLine,navigation,affordances};
})();
