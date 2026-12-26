// Run at the repository root with Node and ImageMagick 7. The two orthographic
// drawings share a scale. Extend their boundary pixels into the paper so that
// filtering the UVs at a sleeve or boot edge never pulls in a white fringe.
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';

const width = 1056, height = 720;
for (const file of readdirSync('characters/maps/heroes').filter(name => name.endsWith('.png'))) {
  const rgb = execFileSync('magick', ['characters/maps/heroes/' + file, '-crop', width+'x'+height+'+0+84',
    '+repage', '-depth','8','rgb:-'],{maxBuffer:5e6});
  const distance = new Uint16Array(width*height);
  for (let i=0; i<distance.length; i++) {
    const p = i*3;
    if (Math.abs(rgb[p]-245)+Math.abs(rgb[p+1]-241)+Math.abs(rgb[p+2]-233)<110) distance[i]=65535;
  }
  function spread(i, near) {
    if (distance[i]<=distance[near]+1) return;
    distance[i]=distance[near]+1;
    rgb.copy(rgb,i*3,near*3,near*3+3);
  }
  for(const d of [1,-1]) for(let i=d>0?0:distance.length-1;i>=0 && i<distance.length;i+=d) {
    if (i%width!==(d>0?0:width-1)) spread(i,i-d);
    if (i-d*width>=0 && i-d*width<distance.length) spread(i,i-d*width);
  }
  execFileSync('magick',['-size',width+'x'+height,'-depth','8','rgb:-','-quality','91',
    'game/public/models/'+file.replace('.png','.webp')],{input:rgb});
}
