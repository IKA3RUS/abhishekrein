vOpacity = cloudOpacity;
vCutClip = gl_Position;
vec2 tileCell = vec2(mod(cloudTile, atlasGrid), floor(cloudTile / atlasGrid));
vMapUv = (vMapUv + tileCell) / atlasGrid;
