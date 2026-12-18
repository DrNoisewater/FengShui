// Feng shui checks. Pure functions of the item list, the catalog and the wall segments.
import { zoneOf } from './house.js';
const D2R = Math.PI / 180;
export const DOORS=[['Den opening',6,10.5],['Patio slider',8,0],['Bedroom door',12.8,12.4],['Bedroom entry',14.15,10.5],['Primary bath door',21.3,10.5],['Closet door',15.5,13.65],['Bath door',12.8,22.9],['Bedroom 2 door',15,37.2],['Front door',19,40],['Garage door',12.4,42],['Pantry door',2.25,37]];
// footprint half-extents of a rotated item
export function fp(T,it){const d=T[it.t],c=Math.abs(Math.cos(it.r*D2R)),s=Math.abs(Math.sin(it.r*D2R));return{hw:d.w/2*c+d.d/2*s,hd:d.w/2*s+d.d/2*c}}
export function checks(items,T,segs){
const fw=it=>[Math.sin(it.r*D2R),Math.cos(it.r*D2R)];
const inRect=(it,x0,z0,x1,z1)=>it.x>=x0&&it.x<=x1&&it.z>=z0&&it.z<=z1;
function wallDist(x,z){let m=1e9;for(const [x0,z0,x1,z1] of segs){const cx=Math.max(Math.min(x0,x1),Math.min(x,Math.max(x0,x1))),cz=Math.max(Math.min(z0,z1),Math.min(z,Math.max(z0,z1)));m=Math.min(m,Math.hypot(x-cx,z-cz))}return m}
const out=[],ok=(p,t,s)=>out.push({p:!!p,t,s});
 const bed=items.find(i=>/^bed_/.test(i.t)&&inRect(i,12.8,0,25.5,10.5));
 if(bed){const f=fw(bed),vx=14.15-bed.x,vz=10.5-bed.z,L=Math.hypot(vx,vz),fwd=(f[0]*vx+f[1]*vz)/L,lat=Math.abs(f[0]*vz-f[1]*vx);const hb=wallDist(bed.x-f[0]*3.6,bed.z-f[1]*3.6);
  ok(fwd>.15,'Bed can see the bedroom door','In the command position you see who comes in without turning your head.');
  ok(!(fwd>0&&lat<T[bed.t].w/2),'Bed is not in line with the door','Feet pointing straight out the door is the "coffin position".');
  ok(hb<.9,'Headboard against a solid wall','A solid wall behind the bed gives support and stability.')}
 else ok(0,'Primary bedroom has a bed','Place a bed in the primary bedroom.');
 const desk=items.find(i=>i.t==='desk_L');if(desk){const f=fw(desk),door=inRect(desk,0,0,12.8,10.5)?[6,10.5]:DOORS.map(d=>[d[1],d[2]]).sort((a,b)=>Math.hypot(a[0]-desk.x,a[1]-desk.z)-Math.hypot(b[0]-desk.x,b[1]-desk.z))[0];const vx=door[0]-desk.x,vz=door[1]-desk.z,L=Math.hypot(vx,vz);ok((-f[0]*vx-f[1]*vz)/L>.2,'Desk faces the room’s entry','Sitting with your back to the door is said to invite distraction and missed opportunities.')}
 const sofa=items.find(i=>i.t==='sectional'||i.t==='sofa');if(sofa){const f=fw(sofa);ok(wallDist(sofa.x-f[0]*T[sofa.t].d/2,sofa.z-f[1]*T[sofa.t].d/2)<1.3,'Sofa has a wall behind it','A backed sofa feels secure; a floating one is better with a console or plant behind it.')}
 const blocked=DOORS.filter(([n,x,z])=>items.some(it=>{if(T[it.t].flat||T[it.t].stack||T[it.t].wall||it.t==='mirror')return false;const f=fp(T,it),cx=Math.max(it.x-f.hw,Math.min(x,it.x+f.hw)),cz=Math.max(it.z-f.hd,Math.min(z,it.z+f.hd));return Math.hypot(x-cx,z-cz)<1.3})).map(d=>d[0]);
 ok(!blocked.length,'Doorways are clear',blocked.length?'Blocked: '+blocked.join(', ')+'.':'Chi enters through doors, so keep about 3 ft clear around each one.');
 const zi=i=>zoneOf(i.x,i.z);
 ok(items.some(i=>T[i.t].plant&&zi(i)===0),'Wood in the Wealth corner','Back-left from the entry (the den): add a healthy plant.');
 ok(items.some(i=>T[i.t].light&&!i.off&&zi(i)===1),'Fire in the Fame area','Back-centre: a lamp or warm light here.');
 ok(items.filter(i=>(i.t==='nightstand'||i.t==='table_lamp')&&zi(i)===2).length>=2,'Pairs in Relationships','Back-right (primary bedroom): matching nightstands or lamps on both sides of the bed.');
 ok(items.some(i=>T[i.t].plant&&zi(i)===3),'Wood in the Family area','Middle-left (living room): a plant.');
 const mir=items.filter(i=>i.t==='mirror'&&bed&&inRect(i,12.8,0,25.5,10.5));ok(!mir.some(m=>{const f=fw(m),vx=bed.x-m.x,vz=bed.z-m.z;return(f[0]*vx+f[1]*vz)/Math.hypot(vx,vz)>.5}),'No mirror facing the bed','Mirrors facing the bed are said to disturb rest.');
 const bins=items.filter(i=>i.t==='bin'&&i.z<42).length;ok(bins<=2,'Living spaces are uncluttered',bins+' storage totes inside the home. Stored clutter is stuck energy; the garage is a better home for them.');
 return out}
