// Only paintings with a dedicated visual treatment belong on the route.
// The source index also selects the corresponding atlas cell and palette.
export const route=[
 {id:'flowers',source:0,style:{sunflower:1,sun:1,haze:0xffdf89}},
 {id:'iris',source:1,style:{iris:1,haze:0x95afa3}},
 {id:'almond',source:2,style:{blossom:1,haze:0x91d8db}},
 {id:'bridge',source:12,style:{water:1}},
 {id:'house',source:6,style:{house:1,haze:0xffcc76}},
 {id:'wheat',source:7,style:{wheat:1,cypress:1}},
 {id:'harvest',source:8,style:{wheat:1,harvest:1,haze:0xddb775}},
 {id:'crows',source:11,style:{wheat:1,storm:1,haze:0x45588a}},
 {id:'sower',source:9,style:{wheat:.48,sunset:1,sun:1,haze:0xffb137}},
 {id:'cafe',source:13,style:{cafe:1,night:1}},
 {id:'stars',source:14,style:{town:1,night:1,cypress:1,swirl:1}},
 {id:'river',source:15,style:{night:1,water:1}}
]
const defaults={house:0,harvest:0,storm:0,sunset:0,cafe:0,sunflower:0,iris:0,blossom:0,olive:0,town:0,water:0,night:0,swirl:0,wheat:0,cypress:0,sun:0}
export function profile(work,i){
 return {...defaults,haze:parseInt(work[4],16),...route[i].style}
}
