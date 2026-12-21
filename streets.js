// Movement is defined on the same half-metre cells as a BLTClans mission.
export const cell=(x,y)=>(y+256)*512+x+256;
export function streets(runs){
 const cells=new Map();
 for(const [j,end,i,z,h] of runs)for(let k=i;k<end;k++)cells.set(cell(k,j),[k,j,z,h]);
 const key=([x,y])=>cell(Math.floor(x*2),Math.floor(y*2));
 function centre(id){
   const [x,y,z,h]=cells.get(id);
   return [x/2+.25,y/2+.25,(z+h)*.5];
 }
 // Breadth first from the destination. Diagonals require both intervening
 // edges to be open. No clipping through corners when a target changes.
 function path(from,to){
   if(!cells.has(from)||!cells.has(to))return null;
   const next=new Map([[to,null]]),queue=[to];
   for(let i=0;i<queue.length&&!next.has(from);i++){
     const here=queue[i];
     for(const delta of [1,-1,512,-512]){
       const n=here+delta;
       if(cells.has(n)&&!next.has(n)){next.set(n,here);queue.push(n)}
     }
   }
   if(!next.has(from))return null;
   const route=[];
   for(let p=from;p!==to;){
     const n=next.get(p),r=next.get(n);
     if(r!==null&&Math.abs(n-p)!==Math.abs(r-n)&&cells.has(p+r-n))p=r;
     else p=n;
     route.push(centre(p));
   }
   return route.reverse();
 }
 function actor(slot,start){
   let route=[],returnAt=0;
   const pos=[...centre(start),Math.PI];
   const row={slot,pos,pose:'',result:'idle'};
   function command(action,goal){
     const moves=action==='walk'?path(key(pos),goal):[];
     if(!moves)return false;
     route=moves;
     if(action==='walk'&&!route.length)route=[centre(goal)];
     row.result=route.length?'walk':'idle';
     row.pose=action==='stop'||action==='walk'?'':action;
     returnAt=action==='crouch'?0:performance.now()+5500;
     return true;
   }
   function tick(dt){
     if(!route.length){
       if(!row.pose||!returnAt||performance.now()<returnAt)return false;
       row.pose='';return true;
     }
     let budget=dt*1.65;
     while(route.length&&budget>0){
       const [x,y]=route.at(-1),dx=x-pos[0],dy=y-pos[1],distance=Math.hypot(dx,dy);
       if(distance>.001)pos[3]=Math.atan2(dx,-dy);
       if(distance<=budget){pos[0]=x;pos[1]=y;route.pop()}
       else{pos[0]+=dx*budget/distance;pos[1]+=dy*budget/distance}
       budget-=distance;
     }
     const [,j,lo,hi]=cells.get(key(pos));
     pos[2]=lo+(hi-lo)*(pos[1]*2-j);
     if(!route.length)row.result='idle';
     return true;
   }
   return {row,tick,command};
 }
 return {cells,key,centre,actor,path};
}
