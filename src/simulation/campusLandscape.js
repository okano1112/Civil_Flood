import { PERIMETER } from "./campusPlan.js";
import { ANGLE } from "./campusView.js";
import { drawPaving } from "./campusPaving.js";
import { drawArchitecture, drawShadows } from "./campusBuildings.js";
import { drawEntrance } from "./campusEntrance.js";

const TAU = Math.PI * 2;
// Road-aligned survey coordinates, shared by the pavement and the flood layer.
export const ROAD_MEDIAN_Y = 377;

function fill(ctx, color, x, y, w, h) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function oval(ctx,x,y,w,h,color) {
  ctx.beginPath();
  ctx.ellipse(x,y,w,h,0,0,TAU);
  ctx.fillStyle = color;
  ctx.fill();
}

// The drawing shows the BTS station at the Bang Bua gate, offset towards 11.
// Keep the viaduct on the road median, clear of the driveway and the pond.
function frontage(ctx) {
  ctx.save();
  ctx.rotate(ANGLE);
  fill(ctx,"#d0cdbf",-400,272,4000,207);
  fill(ctx,"#fbf7e8",-400,296,4000,164);
  fill(ctx,"#596772",-400,300,4000,155);
  for(const y of [321,345,369,402,426,450]) {
    for(let x=-400;x<3600;x+=40) fill(ctx,"#faf7e0cc",x,y,19,1.7);
  }
  for (let n=0;n<45;n++) {
    const x=n*57 + 73*Math.sin(n*17);
    if (x>1500 && x<1750) continue;
    const y=[310,335,357,414,437][n%5];
    fill(ctx,"#1a253994",x+3,y+2,23,11);
    fill(ctx,["#bbc4cc","#d08e74","#314861","#faf5e6","#7f949b"][n%5],x,y,22,10);
    fill(ctx,"#384154",x+3,y+1,15,8);
    fill(ctx,"#d2d9d8",x+6,y+1,9,8);
  }
  fill(ctx,"#eef0d7",0,ROAD_MEDIAN_Y,3400,14);
  fill(ctx,"#739461",0,ROAD_MEDIAN_Y+2,3400,10);
  ctx.restore();
}

function skytrain(ctx,lift) {
  ctx.save();
  ctx.rotate(ANGLE);
  // Station roof and a short train, deliberately away from the gate.
  const railY=389-lift*29;
  fill(ctx,"#13233655",-400,375,4000,40);
  fill(ctx,"#586877",-400,railY-17,4000,39);
  fill(ctx,"#c1c6c1",-400,railY-18,4000,34);
  for(let i=-400;i<3600;i+=6) fill(ctx,"#788288",i,railY-16,2,30);
  for(const y of [-17,-12,-5,5,12,17]) fill(ctx,"#f1f1e7",-400,railY+y,4000,1.8);
  // Tapered fascias and the two barrel-vaulted platform roofs.
  fill(ctx,"#485968",180,railY-46,485,115);
  fill(ctx,"#254967",180,railY+45,485,16);
  fill(ctx,"#8fa2ac",180,railY+54,485,5);
  for(let x=188;x<655;x+=25) fill(ctx,"#d5dfe6",x,railY+43,2.2,17);
  const roof=ctx.createLinearGradient(0,railY-57,0,railY+57);
  roof.addColorStop(0,"#b5cbd3");
  roof.addColorStop(0.18,"#fffef5");
  roof.addColorStop(0.45,"#a6b9c1");
  roof.addColorStop(0.52,"#93aab6");
  roof.addColorStop(0.68,"#fbfeff");
  roof.addColorStop(1,"#8095a4");
  fill(ctx,roof,175,railY-53,494,98);
  for(let x=178;x<665;x+=8) fill(ctx,"#62737f4d",x,railY-52,1.1,95);
  for(let x=175;x<665;x+=49) fill(ctx,"#fbfffb99",x,railY-52,2,95);
  fill(ctx,"#8b9da2",180,railY-10,486,11);
  for(const x of [692,789,886,983]){
    fill(ctx,"#142b45",x,railY+3,97,19);
    fill(ctx,"#193e94",x,railY,94,20);
    fill(ctx,"#ee4447",x,railY,94,15);
    fill(ctx,"#e8edef",x,railY,94,13);
    for(let i=0;i<8;i++) fill(ctx,"#06193b",x+3+i*11,railY+14,8,4);
    for(const u of [12,62]) fill(ctx,"#c0cace",x+u,railY+2,19,8);
  }
  fill(ctx,"#163b66",1073,railY,8,19);
  fill(ctx,"#c82c3c",1077,railY+13,5,6);
  ctx.restore();
}

function plazaFlags(ctx,lift) {
  if (!lift) return;
  ctx.save();
  ctx.translate(547,563);
  ctx.rotate(ANGLE);
  for (let i=0;i<5;i++) {
    const x = i*21;
    const ground=10-Math.abs(i-2)*2;
    const height=lift*(80-Math.abs(i-2)*9);
    oval(ctx,x,ground,7,4,"#9e8e78");
    oval(ctx,x,ground-2,5,3,"#e8ebde");
    fill(ctx,"#4b5d67",x,ground-height,2,height);
    fill(ctx,"#fafbfb",x,ground-height,0.8,height);
    oval(ctx,x+1,ground-height,1.9,1.9,"#e9c259");
    for(let segment=0;segment<21;segment++){
      const y=ground-height+2+Math.sin(segment/4)*1.3+segment*0.14;
      if(i%2) fill(ctx,"#cc1d72",x-segment-1,y,1.5,13);
      else {
        fill(ctx,"#c52a3c",x-segment-1,y,1.5,13);
        fill(ctx,"white",x-segment-1,y+2,1.5,9);
        fill(ctx,"#283675",x-segment-1,y+4,1.5,5);
      }
    }
  }
  ctx.restore();
}

// Individual trees are repeated with deterministic variations, not re-randomised
// when a simulation frame changes. The roadside palms leave the gate visible.
function planting(ctx, lift, front = false) {
  let seed=113;
  const random=()=> (seed=seed*16807%2147483647)/2147483647;
  function tree(x,y,r,palm=false) {
    const rise=lift*r*(palm?2.55:1.18);
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(ANGLE);
    oval(ctx,r*0.6,r*0.43,r*1.12,r*0.75,"#122a3040");
    fill(ctx,"#79604d",-1.7,-rise,3.4,rise);
    ctx.translate(0,-rise);
    if(palm) {
      ctx.rotate(random()*2);
      for(let j=0;j<12;j++) {
        const s=r*(0.65+random()*0.46);
        ctx.rotate(0.52);
        ctx.fillStyle=["#335833","#548044","#739744","#96b953"][j%4];
        ctx.beginPath();
        ctx.moveTo(0,0);
        ctx.quadraticCurveTo(s/2,-s/3,s,s*0.1);
        ctx.quadraticCurveTo(s/2,s*0.18,0,0);
        ctx.fill();
        ctx.strokeStyle="#bfd8799e";
        ctx.lineWidth=0.75;
        ctx.beginPath();
        ctx.moveTo(0,0);
        ctx.quadraticCurveTo(s/2,-s/8,s,s*0.1);
        ctx.stroke();
      }
    } else {
      const g=ctx.createRadialGradient(-r*0.4,-r*0.35,0,0,0,r);
      const light = random() > 0.5;
      g.addColorStop(0,light?"#b0ca6c":"#88b86a");
      g.addColorStop(0.65,light?"#6e9e4f":"#4d8b58");
      g.addColorStop(1,"#285c43");
      for(let i=0;i<10;i++){
        const a=i*TAU/10;
        const s=r*(0.25+random()*0.32);
        oval(ctx,r*0.6*Math.cos(a),r*0.6*Math.sin(a),s,s,g);
      }
      oval(ctx,0,0,r*0.75,r*0.75,g);
      for(let i=0;i<44;i++) {
        const a=random()*TAU,d=random()*r*0.95;
        oval(ctx,Math.cos(a)*d,Math.sin(a)*d,r*0.15,r*0.12,
          random()>0.47 ? "#d4ef973a" : "#113b293a");
      }
    }
    ctx.restore();
  }
  function row(x,y,dx,dy,n,size,palm) {
    for(let i=0;i<n;i++) tree(x+i*dx+random()*3,y+i*dy,size*(0.75+random()*0.42),palm);
  }
  if (front) {
    row(1003,861,30,16,8,16,true);
    row(445,520,18,10,4,19);
    row(730,687,24,12,9,17);
    row(1423,677,26,0,3,13);
    row(1338,652,0,16,3,12);
    row(1593,673,10,0,2,12);

    row(1373,929,0,32,4,11,true);
    row(1400,1074,29,15,8,16,true);
    row(1604,959,0,33,3,10,true);
    return;
  }
  row(938,108,22,0,8,17);
  row(927,120,0,28,6,17);
  row(981,144,0,24,6,14);
  row(1004,278,0,26,5,11);
  row(933,383,20,-1,9,13);
  row(972,522,23,0,7,11);
  row(1180,421,26,0,4,11);
  row(1266,423,0,32,6,14);
  row(1260,600,0,35,5,11);
  row(1333,530,0,37,10,13,true);
  row(1357,768,31,-0.3,9,12,true);
  row(1358,852,34,-0.4,5,11,true);
  row(1671,920,0,35,8,13);
  for(let j=0;j<29;j++) tree(1690+random()*106,922+random()*243,10+random()*17,j%4===0);
  row(1812,936,-0.75,29,10,16);
  row(1026,732,22,12,4,15);
  row(1190,845,13,15,4,16);
  row(1104,534,-13,22,6,12);
  row(930,429,0,21,5,12);
  row(885,502,9,12,3,11);
  row(747,539,22,-3,4,12);
  row(1107,806,29,15,4,16,true);
  row(1172,378,27,0,6,16);
  row(1209,325,32,0,4,16,true);
  row(1147,466,24,0,5,15);
  row(1353,559,0,23,4,13);
  row(1615,433,0,24,7,13);
  row(1632,685,18,0,3,15);
  row(1673,886,22,0,6,15);
  row(1150,859,24,12,4,14,true);
}

export function drawGround(ctx, lift) {
  const site=new Path2D();
  for(const [x,y] of PERIMETER) site.lineTo(x,y);
  site.closePath();
  // The survey identifies a lane and adjacent land to the rear. No canal
  // is traced along the boundary of 11 in the supplied document.
  for(const width of [40,29]) {
    ctx.strokeStyle=width===40?"#fafbf8":"#c6d2d1";
    ctx.lineWidth=width;
    ctx.stroke(new Path2D("M-350 47L167 67L3260 93 M12 365L112 269L147 67"));
  }
  frontage(ctx);
  ctx.save();
  ctx.translate(14,12);
  ctx.fillStyle="#19394036";
  ctx.fill(site);
  ctx.restore();
  ctx.fillStyle="#eee9dc";
  ctx.lineWidth=12;
  ctx.strokeStyle="#fcfaf5";
  ctx.stroke(site);
  ctx.fill(site);
  ctx.save();
  ctx.clip(site);
  ctx.fillStyle="#abc483";
  ctx.fill(new Path2D("M1656 887L1830 896L1822 1301L1662 1212Z"));
  ctx.fill(new Path2D("M982 782L1261 935L1243 972L953 824Z"));
  drawPaving(ctx);
  drawShadows(ctx,lift);
  ctx.restore();
}

export function drawStructures(ctx, lift, focus) {
  drawEntrance(ctx,lift);
  planting(ctx,lift);
  drawArchitecture(ctx,lift,focus);
  planting(ctx,lift,true);
  plazaFlags(ctx,lift);
  skytrain(ctx,lift);
}
