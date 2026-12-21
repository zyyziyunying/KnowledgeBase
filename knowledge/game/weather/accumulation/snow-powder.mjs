// Shared fragment functions. Pass positions and eye distance in metres.
// Channels: grain, directional streaks, sparse glints.
export const powderGLSL=`
    float hash(vec2 p){
      vec3 v=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
      v+=dot(v,v.yzx+19.19);
      return fract((v.x+v.y)*v.z);
    }
    float valueNoise(vec2 p){
      vec2 q=floor(p),f=fract(p);
      f=f*f*(3.-2.*f);
      return mix(mix(hash(q),hash(q+vec2(1,0)),f.x),
                 mix(hash(q+vec2(0,1)),hash(q+1.),f.x),f.y);
    }
    vec3 snowPowder(vec2 p,float dist){
      // World-fixed powder and small wind-swept striations, shaded only.
      float nearFade=1.-smoothstep(6.,17.,dist);
      float grain=valueNoise(p*178.);
      float grit=valueNoise(p*60.);
      vec2 f=vec2(p.x*.78+p.y*.32,p.y-.18*p.x);
      f.y+=.083*valueNoise(p*2.5)+.028*valueNoise(p*7.);
      float wind=valueNoise(f*vec2(4.,30.))-.5;
      float rough=(.52*(grain-.5)+.33*(grit-.5)+.15*wind)*nearFade;
      float flash=pow(hash(floor(p*260.)),95.)*nearFade;
      return vec3(rough,wind*nearFade,flash);
    }
`;
