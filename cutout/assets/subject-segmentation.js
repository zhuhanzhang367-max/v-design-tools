/* Interactive colour-model graph cut. Every mask follows image data;
   there is no ellipse, template, prompt keyword, or hidden image-specific shape. */
(function(root){
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  function model(data,labels,target,hard,markers,k=7,autoPrior=null){
    const points=[];const n=labels.length,stride=Math.max(1,Math.floor(n/14000));
    for(let p=0;p<n;p+=stride)if(labels[p]===target&&hard[p]!==1-target&&(!autoPrior||(target?autoPrior[p]>.62:autoPrior[p]<.22)))points.push(p);
    // User marks must influence the learned colours, even when a narrow stroke
    // falls between uniform samples. Outside-box pixels are not user marks.
    if(markers){const marked=[];for(let p=0;p<n;p++)if(markers[p]===(target?1:2))marked.push(p);
      if(marked.length){const samples=Math.min(6000,Math.max(50,Math.floor(points.length*.08)));for(let j=0;j<samples;j++)points.push(marked[Math.floor(j*marked.length/samples)]);}
    }
    if(!points.length)throw Error(target?'未找到主体样本，请在主体上标记保留。':'未找到背景样本，请标记背景或缩小选框。');
    const centers=[Array.from(data.subarray(points[0]*4,points[0]*4+3))];
    for(let c=1;c<Math.min(k,points.length);c++){
      let best=points[0],maximum=-1;
      for(const p of points){const i=p*4;let d=Infinity;for(const m of centers)d=Math.min(d,(data[i]-m[0])**2+(data[i+1]-m[1])**2+(data[i+2]-m[2])**2);if(d>maximum){maximum=d;best=p;}}
      centers.push(Array.from(data.subarray(best*4,best*4+3)));
    }
    let groups;
    for(let round=0;round<7;round++){
      groups=centers.map(()=>({sum:[0,0,0],sq:[0,0,0],count:0}));
      for(const p of points){const i=p*4;let best=0,distance=Infinity;for(let c=0;c<centers.length;c++){const m=centers[c],d=(data[i]-m[0])**2+(data[i+1]-m[1])**2+(data[i+2]-m[2])**2;if(d<distance){distance=d;best=c;}}const g=groups[best];g.count++;for(let c=0;c<3;c++){g.sum[c]+=data[i+c];g.sq[c]+=data[i+c]**2;}}
      for(let c=0;c<centers.length;c++)if(groups[c].count)centers[c]=groups[c].sum.map(v=>v/groups[c].count);
    }
    return groups.filter(g=>g.count).map(g=>{const mean=g.sum.map(v=>v/g.count),variance=g.sq.map((v,c)=>Math.max(36,v/g.count-mean[c]**2));return {mean,variance,bias:Math.log(variance[0]*variance[1]*variance[2])*.5-Math.log(g.count/points.length)};});
  }
  function distances(w,h,starts,steps){
    const n=w*h,d=new Float32Array(n).fill(Infinity),heap=new Int32Array(n),positions=new Int32Array(n).fill(-1);let size=0;
    function up(p){let i=positions[p];while(i){const parent=(i-1)>>1,q=heap[parent];if(d[q]<=d[p])break;heap[i]=q;positions[q]=i;i=parent;}heap[i]=p;positions[p]=i;}
    function update(p,v){if(v>=d[p])return;d[p]=v;if(positions[p]<0){positions[p]=size;heap[size++]=p;}up(p);}
    for(let p=0;p<n;p++)if(starts[p])update(p,0);
    while(size){const p=heap[0],last=heap[--size];positions[p]=-1;
      if(size){let i=0;while(i*2+1<size){let child=i*2+1;if(child+1<size&&d[heap[child+1]]<d[heap[child]])child++;if(d[last]<=d[heap[child]])break;heap[i]=heap[child];positions[heap[i]]=i;i=child;}heap[i]=last;positions[last]=i;}
      const v=d[p];if(p%w)update(p-1,v+steps[p*2]);if(p%w<w-1)update(p+1,v+steps[(p+1)*2]);if(p>=w)update(p-w,v+steps[p*2+1]);if(p<n-w)update(p+w,v+steps[(p+w)*2+1]);
    }
    return d;
  }
  function cost(data,p,mixture){const i=p*4;let best=Infinity;for(const m of mixture){let n=m.bias;for(let c=0;c<3;c++)n+=(data[i+c]-m.mean[c])**2/(2*m.variance[c]);best=Math.min(best,n);}return best;}
  class Flow{
    constructor(n,edgeCount){this.n=n;this.head=new Int32Array(n).fill(-1);this.to=new Int32Array(edgeCount);this.next=new Int32Array(edgeCount);this.cap=new Float64Array(edgeCount);this.count=0;}
    add(a,b,capacity,reverse=0){const i=this.count;this.to[i]=b;this.cap[i]=capacity;this.next[i]=this.head[a];this.head[a]=i;this.to[i+1]=a;this.cap[i+1]=reverse;this.next[i+1]=this.head[b];this.head[b]=i+1;this.count+=2;}
    cut(source,sink){
      const {n,head,to,next,cap}=this,levels=new Int32Array(n),queue=new Int32Array(n),ptr=new Int32Array(n),nodes=new Int32Array(n),edges=new Int32Array(n),low=new Float64Array(n),eps=1e-8;
      while(true){
        levels.fill(-1);levels[source]=0;let h=0,t=1;queue[0]=source;
        while(h<t){const u=queue[h++];for(let e=head[u];e!==-1;e=next[e])if(cap[e]>eps&&levels[to[e]]<0){levels[to[e]]=levels[u]+1;queue[t++]=to[e];}}
        if(levels[sink]<0)break;ptr.set(head);let depth=0;nodes[0]=source;low[0]=1e20;
        while(depth>=0){
          const u=nodes[depth];
          if(u===sink){const pushed=low[depth];for(let j=0;j<depth;j++){cap[edges[j]]-=pushed;cap[edges[j]^1]+=pushed;}depth=0;continue;}
          let e=ptr[u];while(e!==-1&&(cap[e]<=eps||levels[to[e]]!==levels[u]+1))e=next[e];ptr[u]=e;
          if(e===-1){levels[u]=-1;if(depth===0)break;depth--;ptr[nodes[depth]]=next[edges[depth]];}
          else{edges[depth]=e;nodes[depth+1]=to[e];low[depth+1]=Math.min(low[depth],cap[e]);depth++;}
        }
      }
      const reachable=new Uint8Array(n);let h=0,t=1;queue[0]=source;reachable[source]=1;
      while(h<t){const u=queue[h++];for(let e=head[u];e!==-1;e=next[e])if(cap[e]>eps&&!reachable[to[e]]){reachable[to[e]]=1;queue[t++]=to[e];}}
      return reachable;
    }
  }
  function segment(data,w,h,{rect=null,seeds=null,previous=null,band=0,inwardOnly=false,editable=null,iterations=4}={},progress=()=>{}){
    if(data.length!==w*h*4||w<2||h<2)throw Error('图像数据无效。');
    const n=w*h,hard=new Int8Array(n).fill(-1),labels=new Uint8Array(n),guided=Boolean(seeds?.some(v=>v>0)),autoMode=!guided&&!previous;
    const box=rect||{x:0,y:0,width:w,height:h};
    const left=clamp(Math.floor(box.x),0,w-1),top=clamp(Math.floor(box.y),0,h-1),right=clamp(Math.ceil(box.x+box.width),1,w),bottom=clamp(Math.ceil(box.y+box.height),1,h);
    if(right-left<3||bottom-top<3)throw Error('请框住完整物体，选择区域过小。');
    const uncertain=previous&&band?boundaryBand(previous,w,h,band,seeds):null;
    const prior=autoMode?new Float32Array(n):null;
    const boxWidth=Math.max(1,right-left),boxHeight=Math.max(1,bottom-top),boxMin=Math.min(boxWidth,boxHeight),edgeBand=Math.max(8,Math.min(128,Math.round(boxMin*.18))),hardEdgeBand=Math.max(1,Math.min(3,Math.round(boxMin*.006)));
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const p=y*w+x;
      const outside=x<left||x>=right||y<top||y>=bottom||data[p*4+3]===0;
      hard[p]=outside?0:-1;labels[p]=outside?0:previous?Number(previous[p]>=128):1;
      if(autoMode&&!outside){
        const edgeDistance=Math.min(x-left,right-1-x,y-top,bottom-1-y);
        const edgeScore=clamp(edgeDistance/Math.max(1,edgeBand*1.6),0,1);
        const nx=(x-(left+right-1)*.5)/(boxWidth*.5),ny=(y-(top+bottom-1)*.5)/(boxHeight*.5);
        const centerScore=clamp(1-Math.sqrt(nx*nx+ny*ny)*.58,0,1);
        prior[p]=edgeScore*.7+centerScore*.3;
        // Keep the initial foreground model conservative. A broad initial
        // foreground region would learn the book/screen inside the box and
        // then grow that background back into the final mask.
        labels[p]=prior[p]>.58?1:0;
        // The narrow inner frame is the most reliable automatic background
        // sample. The user is asked to leave a little background around the
        // subject, so this prevents books/screens from entering the FG model.
        if(edgeDistance<edgeBand)labels[p]=0;
        if(edgeDistance<hardEdgeBand)hard[p]=0;
      }
      if(!outside&&uncertain&&!uncertain[p])hard[p]=labels[p];
      if(previous&&inwardOnly&&previous[p]<128)hard[p]=0;
      if(seeds&&seeds[p]){hard[p]=seeds[p]===1?1:0;labels[p]=hard[p];}
      if(previous&&editable&&!editable[p]){labels[p]=previous[p]>=128?1:0;hard[p]=labels[p];}
    }
    let sum=0,links=0;const ds=(a,b)=>{let d=0;for(let c=0;c<3;c++)d+=(data[a*4+c]-data[b*4+c])**2;return d;};
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const p=y*w+x;if(x){sum+=ds(p,p-1);links++;}if(y){sum+=ds(p,p-w);links++;}}
    const beta=links/(2*Math.max(1,sum)),smooth=guided?34:42,edgeWeights=new Float32Array(n*2);
    const boundaryWeight=(difference)=>autoMode
      ?smooth*Math.exp(-Math.sqrt(difference)/38)+.18
      :smooth*Math.exp(-beta*difference)+.3;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const p=y*w+x;if(x)edgeWeights[p*2]=boundaryWeight(ds(p,p-1));if(y)edgeWeights[p*2+1]=boundaryWeight(ds(p,p-w));}
    let spatial=null;
    if(!band&&seeds?.some(v=>v===1)){
      const fgStart=new Uint8Array(n),bgStart=new Uint8Array(n),steps=new Float32Array(n*2);
      for(let p=0;p<n;p++){fgStart[p]=hard[p]===1?1:0;bgStart[p]=hard[p]===0?1:0;if(p%w)steps[p*2]=1+Math.sqrt(ds(p,p-1))/60;if(p>=w)steps[p*2+1]=1+Math.sqrt(ds(p,p-w))/60;}
      const fgDistance=distances(w,h,fgStart,steps),bgDistance=distances(w,h,bgStart,steps);spatial=new Float32Array(n);
      for(let p=0;p<n;p++)spatial[p]=2*clamp(Math.log((fgDistance[p]+2)/(bgDistance[p]+2)),-3,3);
    }else if(autoMode){
      const bg=model(data,labels,0,hard,null,7,prior),fg=model(data,labels,1,hard,null,7,prior);
      const fgStart=new Uint8Array(n),bgStart=new Uint8Array(n),steps=new Float32Array(n*2);
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const p=y*w+x,centerX=(x-(left+right-1)*.5)/(boxWidth*.5),centerY=(y-(top+bottom-1)*.5)/(boxHeight*.5);
        const advantage=cost(data,p,bg)-cost(data,p,fg);
        fgStart[p]=hard[p]!==0&&centerX*centerX+centerY*centerY<.55&&advantage>1.4?1:0;
        bgStart[p]=hard[p]===0?1:0;
        if(x)steps[p*2]=1+Math.sqrt(ds(p,p-1))/38;
        if(y)steps[p*2+1]=1+Math.sqrt(ds(p,p-w))/38;
      }
      if(fgStart.some(v=>v)){
        const fgDistance=distances(w,h,fgStart,steps),bgDistance=distances(w,h,bgStart,steps);spatial=new Float32Array(n);
        for(let p=0;p<n;p++)spatial[p]=1.8*clamp(Math.log((fgDistance[p]+2)/(bgDistance[p]+2)),-3,3);
      }
    }
    const nodeIds=new Int32Array(n).fill(-1);let active=0;
    for(let p=0;p<n;p++)if(hard[p]<0)nodeIds[p]=active++;
    for(let round=0;round<iterations;round++){
      const bg=model(data,labels,0,hard,seeds,7,autoMode?prior:null),fg=model(data,labels,1,hard,seeds,7,autoMode?prior:null),source=active,sink=active+1,graph=new Flow(active+2,active*8+4);
      for(let p=0;p<n;p++){
        if(hard[p]>=0)continue;
        let background,foreground;
        const colour=cost(data,p,fg)-cost(data,p,bg);
        const colourTerm=autoMode?colour*2.8:(guided?clamp(colour,-6,6):colour);
        background=0;foreground=colourTerm+(guided?(.15+(spatial?.[p]||0)):(spatial?.[p]||0))+(autoMode?-1.35*(prior?.[p]||0):0)+(previous?(previous[p]>=128?-.6:.6):0);const baseline=Math.min(background,foreground);background-=baseline;foreground-=baseline;
        const link=(q,weight,create)=>{if(hard[q]===0)foreground+=weight;else if(hard[q]===1)background+=weight;else if(create)graph.add(nodeIds[p],nodeIds[q],weight,weight);};
        if(p%w)link(p-1,edgeWeights[p*2],true);if(p>=w)link(p-w,edgeWeights[p*2+1],true);
        if(p%w<w-1)link(p+1,edgeWeights[(p+1)*2],false);if(p<n-w)link(p+w,edgeWeights[(p+w)*2+1],false);
        graph.add(source,nodeIds[p],background);graph.add(nodeIds[p],sink,foreground);
      }
      const reachable=graph.cut(source,sink);let changed=0;for(let p=0;p<n;p++){const label=hard[p]>=0?hard[p]:reachable[nodeIds[p]];if(labels[p]!==label)changed++;labels[p]=label;}
      progress((round+1)/iterations);if(round>0&&changed<Math.max(2,n*.0001))break;
    }
    const alpha=new Uint8ClampedArray(n);let count=0;for(let p=0;p<n;p++){alpha[p]=labels[p]?255:0;if(labels[p])count++;}
    if(!count||count<4&&!seeds?.some(v=>v===1))throw Error('没有找到可靠主体。请缩小选框，或在物体上画保留线后再识别。');
    return alpha;
  }
  function boundaryBand(mask,w,h,radius,seeds){
    const band=new Uint8Array(w*h),queue=new Int32Array(w*h);let head=0,tail=0;
    for(let p=0;p<mask.length;p++){const a=mask[p]>=128;if(p%w&&a!==(mask[p-1]>=128)||p>=w&&a!==(mask[p-w]>=128)){if(!band[p]){band[p]=1;queue[tail++]=p;}if(p%w&&!band[p-1]){band[p-1]=1;queue[tail++]=p-1;}if(p>=w&&!band[p-w]){band[p-w]=1;queue[tail++]=p-w;}}}
    for(let p=0;p<mask.length;p++)if(seeds?.[p]&&(seeds[p]===1)!==(mask[p]>=128)&&!band[p]){band[p]=1;queue[tail++]=p;}
    while(head<tail){const p=queue[head++],d=band[p];if(d>=radius+1)continue;const add=q=>{if(!band[q]){band[q]=d+1;queue[tail++]=q;}};if(p%w)add(p-1);if(p%w<w-1)add(p+1);if(p>=w)add(p-w);if(p<mask.length-w)add(p+w);}
    return band;
  }
  // Joint bilateral upsampling: original-resolution colours locate the contour
  // within the coarse mask instead of stretching a low-resolution polygon.
  function refine(data,w,h,small,sw,sh,{rect=null,seeds=null}={}){
    const alpha=new Uint8ClampedArray(w*h),box=rect;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const p=y*w+x,i=p*4;
      if(seeds?.[p]){alpha[p]=seeds[p]===1?255:0;continue;}
      if(!data[i+3]||box&&(x<box.x||x>=box.x+box.width||y<box.y||y>=box.y+box.height)){alpha[p]=0;continue;}
      const fx=(x+.5)*sw/w-.5,fy=(y+.5)*sh/h-.5,cx=clamp(Math.round(fx),0,sw-1),cy=clamp(Math.round(fy),0,sh-1);
      let sum=0,weight=0,lo=255,hi=0;
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const a=small[clamp(cy+dy,0,sh-1)*sw+clamp(cx+dx,0,sw-1)];lo=Math.min(lo,a);hi=Math.max(hi,a);}
      if(lo===hi){alpha[p]=lo;continue;}
      for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
        const sx=clamp(cx+dx,0,sw-1),sy=clamp(cy+dy,0,sh-1),ox=clamp(Math.round((sx+.5)*w/sw-.5),0,w-1),oy=clamp(Math.round((sy+.5)*h/sh-.5),0,h-1),j=(oy*w+ox)*4;
        const cd=(data[i]-data[j])**2+(data[i+1]-data[j+1])**2+(data[i+2]-data[j+2])**2;
        const a=Math.exp(-((sx-fx)**2+(sy-fy)**2)/3-cd/900);sum+=a*small[sy*sw+sx];weight+=a;
      }
      alpha[p]=weight>1e-9?Math.round(clamp((sum/weight-10)/235,0,1)*255):small[cy*sw+cx];
      if(seeds?.[p])alpha[p]=seeds[p]===1?255:0;
    }
    return alpha;
  }
  /*
   * Smooth only the one-pixel contour band. A global blur makes small details
   * translucent and creates a halo; this pass leaves every pixel away from a
   * binary transition untouched. The extra transparent-side samples provide a
   * narrow, natural antialias fringe for hair and other fine contours.
   */
  function featherBoundary(alpha,w,h,{radius=1.15,seeds=null}={}){
    if(!alpha||alpha.length!==w*h||w<2||h<2)return alpha;
    const out=new Uint8ClampedArray(alpha),band=new Uint8Array(w*h),protectedPixels=new Uint8Array(w*h),reach=Math.max(1,Math.ceil(radius));
    if(seeds)for(let p=0;p<seeds.length;p++)if(seeds[p]){
      const x=p%w,y=Math.floor(p/w);
      for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++){if(dx*dx+dy*dy>9)continue;const xx=x+dx,yy=y+dy;if(xx>=0&&xx<w&&yy>=0&&yy<h)protectedPixels[yy*w+xx]=1;}
    }
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const p=y*w+x,a=alpha[p];let mixed=a>0&&a<255;
      if(!mixed){
        if(x&&((alpha[p-1]>127)!==(a>127)))mixed=true;
        else if(x<w-1&&((alpha[p+1]>127)!==(a>127)))mixed=true;
        else if(y&&((alpha[p-w]>127)!==(a>127)))mixed=true;
        else if(y<h-1&&((alpha[p+w]>127)!==(a>127)))mixed=true;
      }
      if(!mixed)continue;
      for(let dy=-reach;dy<=reach;dy++)for(let dx=-reach;dx<=reach;dx++){
        if(dx*dx+dy*dy>reach*reach+1)continue;
        const xx=x+dx,yy=y+dy;if(xx>=0&&xx<w&&yy>=0&&yy<h)band[yy*w+xx]=1;
      }
    }
    const sigma=Math.max(.55,Math.min(1.05,radius*.72));
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const p=y*w+x;if(!band[p]||protectedPixels[p])continue;
      const original=alpha[p];let sum=0,weight=0;
      for(let dy=-reach;dy<=reach;dy++)for(let dx=-reach;dx<=reach;dx++){
        const xx=x+dx,yy=y+dy;if(xx<0||xx>=w||yy<0||yy>=h)continue;
        const d2=dx*dx+dy*dy;if(d2>radius*radius+1)continue;
        const a=alpha[yy*w+xx],weightAt=Math.exp(-d2/(2*sigma*sigma));sum+=a*weightAt;weight+=weightAt;
      }
      if(!weight)continue;
      const average=sum/weight;
      // Keep solid interiors solid and black background black. Only pixels
      // participating in a contour transition receive a soft intermediate.
      if(original>=250&&average>245)out[p]=255;
      else if(original<=5&&average<8)out[p]=0;
      else out[p]=Math.round(original*.32+average*.68);
    }
    return out;
  }
  function composite(rgba,alpha){if(rgba.length!==alpha.length*4)throw Error('蒙版与图像尺寸不一致。');const out=new Uint8ClampedArray(rgba);for(let p=0;p<alpha.length;p++){out[p*4+3]=Math.round(rgba[p*4+3]*alpha[p]/255);if(!out[p*4+3])out[p*4]=out[p*4+1]=out[p*4+2]=0;}return out;}
  root.SubjectSegmentation={segment,refine,featherBoundary,composite,boundaryBand};
})(globalThis);
