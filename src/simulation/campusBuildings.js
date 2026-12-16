import { ANNEXES, FOOTPRINTS } from "./campusPlan.js";
import { BUILDINGS, S, C } from "./campusView.js";

const box = (x, y, w, h) => [[x,y], [x+w,y], [x+w,y+h], [x,y+h]];
const moveUp = ([x, y], h) => [x + S * h, y - C * h];
function polygon(ctx, points, color, stroke, width = 1) {
  ctx.beginPath();
  for (const [x,y] of points) ctx.lineTo(x,y);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

function rect(ctx, color, x, y, w, h) {
  ctx.fillStyle = color;
  ctx.fillRect(x,y,w,h);
}

function gradient(ctx, length, colors, vertical = false) {
  const g = ctx.createLinearGradient(0, 0, vertical ? 0 : length, vertical ? length : 0);
  colors.forEach((color,i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}

// Each visible elevation is drawn in its own local axes in the vertical plane.
function elevation(ctx, left, right, top, lift, paint) {
  const dx = right[0] - left[0], dy = right[1] - left[1];
  const length = Math.hypot(dx,dy);
  if (!lift || dx * C + dy * S <= 0.1) return;
  ctx.save();
  const [x,y] = moveUp(left, top * lift);
  ctx.transform(dx/length,dy/length,-S*lift,C*lift,x,y);
  paint(length, dy < -0.5 * length);
  ctx.restore();
}

function glazing(ctx, w, h, divisions = 8) {
  rect(ctx, gradient(ctx,w,["#186077","#51adbb","#2d8698","#20485b"]),0,0,w,h);
  for (let x = 0; x <= w; x += w / divisions) rect(ctx,"#e0f5f792",x,0,0.9,h);
  for (let y = 0; y < h; y += 8) rect(ctx,"#bee9eb88",0,y,w,0.8);
  polygon(ctx, [[0,0],[w*0.8,0],[w*0.18,h],[0,h]],"#ffffff19");
}

function facade(ctx, w, h, floors, skin, shaded) {
  const red = skin === "brick", silver = skin === "silver";
  if (skin === "glass") return glazing(ctx,w,h,Math.max(2,Math.round(w/9)));
  rect(ctx,red ? "#b45942" : silver ? "#9dabb1" : "#f4f1e8",0,0,w,h);
  if (skin === "plant" || w < 5) {
    rect(ctx,"#000c2640",0,0,w,h);
    return;
  }
  const row = h / floors;
  const bays = Math.max(1,Math.floor((w-2) / (skin === "hall" ? 13 : 19)));
  const bay = (w-4)/bays;
  const ribbon = ["band","silver","garage"].includes(skin);
  for (let i=0;i<floors;i++) {
    const y = i * row;
    const sill = row * (skin === "band" ? 0.54 : 0.66);
    rect(ctx,red ? "#874132" : "#a9b6b8",0,y,w,2);
    if (ribbon) {
      rect(ctx,gradient(ctx,w,["#244152","#406370","#25485c","#162e43"]),2,y+2,w-4,sill);
      for (let j=0;j<bays;j++) {
        rect(ctx,"#ffffff45",2 + bay*j,y+2,1.2,sill);
        if (j % 3 === 0) rect(ctx,"#ffffff23",2 + bay*j,y+2,bay*0.85,sill);
      }
    } else {
      for (let j=0;j<bays;j++) {
        const x = 2 + j*bay + bay*0.14;
        rect(ctx,"#fffef4",x-1,y+2,bay*0.77,sill+2);
        rect(ctx,red ? "#734a3e" : "#41708a",x,y+2,bay*0.7,sill);
        rect(ctx,"#152b406e",x,y+2,bay*0.7,2.6);
        rect(ctx,"#f2efebbb",x+bay*0.34,y+2,1.2,sill);
      }
    }
    rect(ctx,"#08182b46",0,y+1.8,w,2.4);
    rect(ctx,red ? "#f6d8bb" : "#fffffa",0,y,w,1.4);
    if (silver && i<2) {
      for (let j=0;j<bays;j++) rect(ctx,"#44535c",2+j*bay,y,3.8,row);
    }
  }
  if (shaded) rect(ctx,"#19324846",0,0,w,h);
  rect(ctx,gradient(ctx,h,["#00000000","#02344b04","#071c3050"],true),0,0,w,h);
  rect(ctx,"#13223655",0,h-3,w,3);
}

function block(ctx, lift, footprint, bottom, top, floors, skin = "white", roof = "#e3e1d9") {
  const walls = footprint.map((a,i) => [footprint[(i+1)%footprint.length],a]);
  const distance = ([a,b]) => (a[1]+b[1])*C - (a[0]+b[0])*S;
  walls.sort((a,b) => distance(a)-distance(b));
  for (const [a,b] of walls) {
    elevation(ctx,a,b,top,lift,(w,shaded) => facade(ctx,w,top-bottom,floors,skin,shaded));
  }
  const cap = footprint.map(p=>moveUp(p,top*lift));
  polygon(ctx,cap,roof,"#697983",1.6);
  polygon(ctx,cap,"transparent","#fffefa",0.75);
  ctx.save();
  ctx.clip();
  ctx.translate(S*lift*top,-C*lift*top);
  ctx.lineWidth = 0.65;
  ctx.strokeStyle = "#656a751e";
  const xs = footprint.map(p=>p[0]), ys = footprint.map(p=>p[1]);
  for (let x=Math.min(...xs);x<Math.max(...xs);x+=15) {
    ctx.beginPath();
    ctx.moveTo(x,Math.min(...ys));
    ctx.lineTo(x,Math.max(...ys));
    ctx.stroke();
  }
  polygon(ctx,footprint,"transparent","#46515242",8);
  polygon(ctx,footprint,"transparent","#fffefa",3);
  ctx.restore();
}

function equipment(ctx, lift, x, y, z, w, h, units) {
  const [px,py] = moveUp([x,y],lift*z);
  rect(ctx,"#2d404947",px+2,py+3,w+3,h+2);
  rect(ctx,"#fdfaf2",px,py,w,h);
  const size = Math.min(h-3,(w-3)/units);
  for (let i=0;i<units;i++) {
    const left = px+1+i*(w-2)/units;
    rect(ctx,"#97a7a9",left,py+1,size,h-2);
    ctx.beginPath();
    ctx.arc(left+size/2,py+h/2,size*0.34,0,Math.PI*2);
    ctx.fillStyle="#596872";
    ctx.fill();
  }
}

function frontFive(ctx,lift,z) {
  // Two red-brick wings flank the recessed glass entrance below the truss.
  block(ctx,lift,box(1380,414,218,178),0,z,15,"band");
  block(ctx,lift,box(1422,428,122,42),z,z+12,1,"plant","#f5f3ec");
  equipment(ctx,lift,1444,502,z,65,14,5);
  equipment(ctx,lift,1410,447,z,10,14,1);
  // Steps between the brick porticos, dark recessed lobby, and glazed doors.
  for (let i=0;i<7;i++) {
    rect(ctx,"#b6b6ad",1460-i,608+i*6,58+i*2,6);
    rect(ctx,"#fcf5df",1460-i,608+i*6,58+i*2,4);
  }
  elevation(ctx,[1460,604],[1518,604],60,lift,w=>{
    rect(ctx,"#263445",0,0,w,60);
    rect(ctx,"#c1bcb0",0,12,w,8);
    rect(ctx,"#a09d94",0,30,w,7);
    ctx.translate(9,39);
    glazing(ctx,w-18,21,4);
  });
  for (const x of [1380,1518]) {
    block(ctx,lift,box(x,576,80,68),0,71,4,"brick","#b4aaa3");
    elevation(ctx,[x,644],[x+80,644],71,lift,w=>{
      rect(ctx,"#aa513c",0,0,w,71);
      ctx.translate(16,2);
      glazing(ctx,48,68,6);
    });
  }
  block(ctx,lift,box(1378,574,222,71),71,75,1,"brick","#b69880");
  ctx.save();
  ctx.translate(S*lift*75,-C*lift*75);
  for(let x=1383;x<=1597;x+=9) rect(ctx,"#f8e2ca",x,575,1.8,69);
  for(let y=578;y<643;y+=14) rect(ctx,"#996d59",1379,y,219,1.8);
  ctx.restore();
  elevation(ctx,[1378,646],[1600,646],78,lift,w=>{
    rect(ctx,"#682f2b",0,0,w,10);
    ctx.strokeStyle="#e9b99c";
    ctx.lineWidth=1.4;
    ctx.beginPath();
    for(let x=0;x<=w;x+=7) ctx.lineTo(x,x%14 ? 1 : 9);
    ctx.stroke();
  });
}

function frontEleven(ctx,lift,z) {
  const podium = [[380,315],[881,324],[883,447],[694,448],[685,456],[500,450],[468,450]];
  for(let i=0;i<=16;i++) {
    const a = Math.PI*i/16;
    podium.push([411+58*Math.cos(a),429+46*Math.sin(a)]);
  }
  podium.push([340,422],[340,360],[380,360]);
  block(ctx,lift,podium,0,94,6,"glass");
  // A second curved glazed bay facing the flag plaza.
  const bay = [[476,395],[605,395]];
  for (let i=0;i<=14;i++) {
    const a=Math.PI*i/14;
    bay.push([540+65*Math.cos(a),419+33*Math.sin(a)]);
  }
  block(ctx,lift,bay,0,94,6,"glass");
  block(ctx,lift,box(695,357,184,90),0,100,6,"brick");
  elevation(ctx,[714,448],[858,448],77,lift,w=>glazing(ctx,w,77,12));
  const tower = [[342,318],[877,324],[877,415],[795,412],[700,408],[601,406],[515,407],[423,414],[342,422]];
  block(ctx,lift,tower,94,z,8,"silver","#cdd3d2");
  for(let i=1;i<7;i++) {
    elevation(ctx,tower[i+2],tower[i+1],z,lift,w=>{
      for(let j=0;j<w;j+=12) {
        rect(ctx,"#283f50",j,0,4,38);
        rect(ctx,"#eeeae1",j,0,2,38);
      }
    });
  }
  block(ctx,lift,box(575,403,49,50),0,z+6,14,"glass");
  block(ctx,lift,box(565,333,87,44),z,z+15,1,"plant","#f3f1ed");
  equipment(ctx,lift,381,348,z,82,17,5);
  equipment(ctx,lift,718,344,z,88,17,6);
  equipment(ctx,lift,718,368,z,88,17,6);
}

function frontOne(ctx,lift,z) {
  block(ctx,lift,FOOTPRINTS[1],0,95,5,"band");
  const tower=[[828,541],[937,566],[958,609],[926,668],[892,679],[790,626],[789,598]];
  block(ctx,lift,tower,95,z,8,"band","#f1ede5");
  block(ctx,lift,[[874,549],[917,565],[927,590],[882,608],[861,589]],z,z+16,1,"plant");
  equipment(ctx,lift,811,601,z,50,12,4);
  elevation(ctx,[792,627],[892,680],z,lift,w=>{
    rect(ctx,"#f6f1e7",w-47,0,47,28);
    rect(ctx,"#823840",0,129,w,5);
    ctx.fillStyle="#273449";
    ctx.font="bold 12px sans-serif";
    ctx.fillText("SPU",w-37,16);
    rect(ctx,"#ba1e5c",w-18,18,8,1.5);
  });
}

function frontTwo(ctx,lift,z) {
  const body = FOOTPRINTS[2];
  block(ctx,lift,body,0,z,4,"band","#c9bfb2");
  const a=body[3], b=body[2];
  elevation(ctx,a,b,z,lift,w=>{
    for (const x of [0,w/2-9,w-18]) {
      rect(ctx,"#f7f4ed",x,0,18,z);
      for(let k=0;k<4;k++) {
        rect(ctx,"#b2c5c9",x+3,k*16+4,12,9);
        rect(ctx,"#fffbf1",x+8,k*16+4,1.6,9);
      }
    }
  });
  ctx.save();
  const [x,y]=moveUp(a,z*lift);
  ctx.translate(x,y);
  ctx.rotate(Math.atan2(b[1]-a[1],b[0]-a[0]));
  for(const offset of [7,121,239]){
    rect(ctx,"#00000027",offset+4,-40,21,35);
    rect(ctx,"#fcfbf4",offset,-44,21,35);
    rect(ctx,"#ddd8cf",offset+2,-42,17,31);
  }
  ctx.restore();
}

function gabled(ctx,lift,poly,z) {
  const [a,b,c,d]=poly.map(p=>moveUp(p,z*lift));
  const mid = (p,q) => moveUp([(p[0]+q[0])/2,(p[1]+q[1])/2],18*lift);
  const u=mid(a,b),v=mid(d,c);
  polygon(ctx,[a,u,v,d],"#f1f3ef","#8c9fa4");
  polygon(ctx,[u,b,c,v],"#acbfc7","#8c9fa4");
  polygon(ctx,[d,v,c],"#f7f6ea","#9fa7a4");
}

function drawBuilding(ctx,lift,id) {
  const z=BUILDINGS[id][1];
  const base=FOOTPRINTS[id];
  if (!lift) {
    // Solid footprints on the plan expose exactly the perimeter the solver
    // masks out, including indentations hidden behind the raised elevations.
    polygon(ctx,base,"#f5f3ec","#889ca4",1.5);
    ctx.save();
    ctx.clip();
    block(ctx,0,base,0,z,1,"white","#d7dfe2");
    ctx.restore();
    return;
  }
  switch(id) {
    case 11: return frontEleven(ctx,lift,z);
    case 1: return frontOne(ctx,lift,z);
    case 2: return frontTwo(ctx,lift,z);
    case 5: return frontFive(ctx,lift,z);
    case 9:
      block(ctx,lift,base,0,z,12,"garage");
      block(ctx,lift,box(1428,262,68,42),z,z+12,1,"plant");
      return equipment(ctx,lift,1432,317,z,54,14,4);
    case 6:
      block(ctx,lift,base,0,72,4,"brick");
      block(ctx,lift,box(1641,131,86,123),72,z,2,"brick","#dbdad3");
      block(ctx,lift,box(1742,118,36,151),0,z+8,6,"brick");
      return block(ctx,lift,box(1683,239,28,43),0,z+6,6,"white");
    case 10:
      block(ctx,lift,base,0,z,6,"hall");
      elevation(ctx,[1265,285],[1310,240],z-6,lift,w=>glazing(ctx,w,63,6));
      return equipment(ctx,lift,1171,155,z,61,14,4);
    case 3:
      block(ctx,lift,base,0,z,2,"white");
      return gabled(ctx,lift,box(1748,714,61,161),z);
    case 7:
      block(ctx,lift,base,0,z,1,"white");
      gabled(ctx,lift,box(1674,398,130,94),z);
      return gabled(ctx,lift,box(1660,499,143,160),z);
    default:
      block(ctx,lift,base,0,z,Math.max(1,Math.round(z/17)),"white");
      if(id===4) equipment(ctx,lift,1674,743,z,32,10,3);
  }
}

export function drawShadows(ctx,lift) {
  ctx.save();
  ctx.lineJoin = "round";
  for(const [id,poly] of Object.entries(FOOTPRINTS)) {
    const h = 4 + BUILDINGS[id][1]*lift*0.52;
    ctx.beginPath();
    for (const [x,y] of poly) ctx.lineTo(x,y);
    ctx.closePath();
    const shade = new Path2D();
    poly.forEach(([x,y],i)=>{
      const [x2,y2]=poly[(i+1)%poly.length];
      shade.moveTo(x,y);
      shade.lineTo(x2,y2);
      shade.lineTo(x2+h,y2+h*0.16);
      shade.lineTo(x+h,y+h*0.16);
      shade.closePath();
    });
    ctx.fillStyle="#1b344938";
    ctx.fill(shade);
    ctx.strokeStyle="#263b5027";
    ctx.lineWidth=9;
    ctx.stroke();
  }
  ctx.restore();
}

export function drawArchitecture(ctx,lift,focus) {
  ctx.save();
  ctx.lineJoin="round";
  for(const [key,poly] of Object.entries(ANNEXES)) {
    if(key!=="guard") block(ctx,lift,poly,0,19,1,"white",key==="coffee"?"#73534a":"#d7dacf");
  }
  // Paint the rear wings first, then the row that faces Phahonyothin Road.
  for(const id of [6,12,9,8,10,7,3,4,5,11,1,2]) {
    // In close-ups, show footprints for wings that hide the selected building
    // or its outdoor survey point. Keep the underlying flood mask unchanged.
    const obscures = (focus?.id===3 && id===4) || (focus?.id===9 && id===5)
      || (focus?.id===12 && (id===9 || id===10));
    drawBuilding(ctx,obscures ? 0 : lift,id);
  }
  ctx.restore();
}
