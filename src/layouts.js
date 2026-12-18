// Layout presets. Items: {t, x, z, r} in feet; r in degrees (0 faces the garage, 90 faces right, 180 faces the patio, -90 faces left).
const P = (...a) => a.map(([t, x, z, r = 0, o]) => ({ t, x, z, r, ...(o || {}) }));
const common=P(['stool',9.6,30.5,-90],['stool',9.6,32.3,-90],['stool',9.6,34.1,-90],['trash',1.6,44.2],['trash',4,44.2],['car_red',5,53.5,180],['car_white',14,53.5,180],['wire_shelf',18.3,13.3,-90]);
export const LAYOUTS={
 now:{n:'As it is now',d:'Your furniture where the video shows it: PC desk and piano in the den by the slider, the sectional against the left wall facing the TV, and bedroom 2 used for storage.',items:[...P(
  ['desk_L',2.8,2.4,0],['pc_tower',4.9,1.1,0],['office_chair',3.4,3.4,180],['piano',1.3,7.6,90],['guitar',.7,5.4,90],['xmas_tree',8.2,7.8],['cat_tree',11.6,1.4],['cat_tree',11.6,9.2,-90],
  ['sectional',3.1,17.2,90],['ottoman',7.6,16,90],['floor_lamp',.8,23.2],['tv_stand',12,16.6,-90],['tv_65',12,16.6,-90],['bookshelf',12.15,20.2,-90],['rug_round',8.3,20.8],
  ['bin',4,26],['bin',6.5,26.2,12],['console',16.5,41.2,180],
  ['bed_queen',21.85,5.2,-90],['nightstand',24.6,1.25,-90],['nightstand',24.6,9.15,-90],['tv_console',13.7,4.8,90],['tv_55',13.7,4.8,90],['dog_crate',17,1.2],['ladder_shelf',19.8,.9],
  ['futon',19,28.3],['bin',14.5,34],['bin',14.5,31.8],['bin',17,35.5],['bin',21,35.5],['tv_55',24.7,33,-90],['wire_shelf',24.6,29.9,-90]),...common]},
 command:{n:'Feng shui: command position',d:'Every key piece now sees its doorway without sitting in line with it. The desk turns so you face the den opening, the bed gets a solid wall behind it, the entry console clears the doors, and wood and fire accents land in the Wealth and Fame corners.',items:[...P(
  ['desk_L',3,4,180],['pc_tower',5.1,5.2,0],['office_chair',2.6,2.4,0],['piano',10.6,5.5,-90],['guitar',11.9,8.8,-90],['plant_tall',.9,.9],['floor_lamp',10.9,.8],['cat_tree',11.6,9.4,-90],
  ['sectional',3.1,18.4,90],['ottoman',7.6,18.2,90],['rug',7,18.4,90],['floor_lamp',.8,12.3],['plant_tall',1,25.1],['tv_stand',12,17.6,-90],['tv_65',12,17.6,-90],['xmas_tree',11.1,26.4],['dining',5.5,25.9],
  ['console',15.7,41.2,180],['table_lamp',16.6,41.2],
  ['bed_queen',18.9,3.7,0],['nightstand',15.25,1,0],['nightstand',22.55,1,0],['table_lamp',15.25,1],['table_lamp',22.55,1],['tv_console',13.7,4.8,90],['tv_55',13.7,4.8,90],['dog_crate',23.9,8.4,-90],['ladder_shelf',24.8,4.5,-90],
  ['futon',19,28.3],['bookshelf',13.5,32,90],['bin',24.4,35.8],['bin',22.2,35.8],['wire_shelf',24.6,31.6,-90]),...common]},
 flow:{n:'Feng shui: open flow',d:'Clutter is the biggest block to chi. The storage totes move to the garage, bedroom 2 becomes a guest room with its own command-position bed, and every doorway and walkway is left clear.',items:null},
 elements:{n:'Feng shui: five elements',d:'Builds on open flow and balances the bagua: plants (wood) in Wealth and Family, lamps (fire) in Fame, pairs in Relationships, a round mirror (metal) in Helpful people and a small fountain (water) at the Career entry.',items:null}
};
{const base=LAYOUTS.command.items.filter(i=>!(i.t==='bin'||(i.t==='futon')||(i.t==='wire_shelf'&&i.z>26)||(i.t==='bookshelf'&&i.z>26)));
 LAYOUTS.flow.items=[...base,...P(['bed_queen',20,30.4,0],['nightstand',16.2,27.6],['nightstand',23.8,27.6],['bookshelf',13.5,32,90],['bin',17.5,44.5],['bin',17.5,46.2],['bin',17.5,47.9],['bin',17.5,49.6],['plant_tall',24.6,36.3])];
 LAYOUTS.elements.items=[...LAYOUTS.flow.items,...P(['table_lamp',16.2,27.6],['table_lamp',23.8,27.6],['mirror',25.3,34.5,-90],['fountain',14.7,41.2],['plant_small',4.8,6.4],['rug_round',19,6.5])];}
