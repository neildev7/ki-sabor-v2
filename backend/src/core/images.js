import { fail as falhar } from './errors.js';

export function inspectImage(buffer, contentType=''){
  if(!Buffer.isBuffer(buffer)||buffer.length<24||buffer.length>5*1024*1024)falhar('INVALID_INPUT',400);
  let tipo=null,largura=0,altura=0,ext='';
  if(buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))){
    tipo='image/png';ext='png';largura=buffer.readUInt32BE(16);altura=buffer.readUInt32BE(20);
  }else if(buffer[0]===0xff&&buffer[1]===0xd8){
    tipo='image/jpeg';ext='jpg';({width: largura,height: altura}=jpegSize(buffer));
  }else if(buffer.toString('ascii',0,4)==='RIFF'&&buffer.toString('ascii',8,12)==='WEBP'){
    tipo='image/webp';ext='webp';({width: largura,height: altura}=webpSize(buffer));
  }
  if(!tipo||!largura||!altura)falhar('INVALID_INPUT',400);
  if(contentType&&String(contentType).split(';')[0].trim().toLowerCase()!==tipo)falhar('INVALID_INPUT',400);
  if(largura>6000||altura>6000||largura*altura>25_000_000)falhar('INVALID_INPUT',400,{reason:'IMAGE_DIMENSIONS'});
  return {mime:tipo,ext,width: largura,height: altura};
}
function jpegSize(b){let i=2;while(i+9<b.length){if(b[i]!==0xff){i++;continue;}const marker=b[i+1];if(marker===0xd8||marker===0xd9){i+=2;continue;}const len=b.readUInt16BE(i+2);if(len<2||i+2+len>b.length)break;if((marker>=0xc0&&marker<=0xc3)||(marker>=0xc5&&marker<=0xc7)||(marker>=0xc9&&marker<=0xcb)||(marker>=0xcd&&marker<=0xcf))return{height:b.readUInt16BE(i+5),width:b.readUInt16BE(i+7)};i+=2+len;}return{width:0,height:0};}
function webpSize(b){const type=b.toString('ascii',12,16);if(type==='VP8X'&&b.length>=30)return{width:1+b.readUIntLE(24,3),height:1+b.readUIntLE(27,3)};if(type==='VP8 '&&b.length>=30&&b[23]===0x9d&&b[24]===0x01&&b[25]===0x2a)return{width:b.readUInt16LE(26)&0x3fff,height:b.readUInt16LE(28)&0x3fff};if(type==='VP8L'&&b.length>=25&&b[20]===0x2f){const bits=b.readUInt32LE(21);return{width:(bits&0x3fff)+1,height:((bits>>>14)&0x3fff)+1};}return{width:0,height:0};}
