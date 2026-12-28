import {studio,num,int,list,json,template} from '../../cli/lib/project/production/common.mjs';
export const weather=studio('weather','performance','build',{
  albedo:list(num(0,1),3,3),rain:num(0,1),exposure:num(.1,4),sun:num(0,12),samples:int(4,48)
},config=>{
  const full=template('storm.gdshader').replaceAll('TAPS',String(config.samples));
  // A shader declaring hint_screen_texture still triggers a framebuffer copy at zero taps.
  const rain=full.slice(full.indexOf('float rain_streak'),full.indexOf('void fragment'));
  const overlay=`shader_type canvas_item;
render_mode unshaded, blend_add;
uniform float rain;
${rain}void fragment(){
	COLOR = vec4(vec3(rain*rain_streak(SCREEN_UV)*0.42),1.0);
}
`;
  return {assets:{'cells.gd':template('cells.gd'),'reflection.mjs':template('reflection.mjs'),'weather.json':json(config),'weather.gd':template('weather.gd'),
    'wet.gdshader':template('wet.gdshader'),'storm.gdshader':full,'drizzle.gdshader':overlay}};
});
