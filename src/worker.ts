/**
 * Vitrine de 9·58. Le domaine principal ne transmet aucune session privée.
 * Le service d'origine décide de l'ouverture et conserve les demandes de rappel.
 */
export interface Env { ASSETS: Fetcher }
const SITE='https://958.fr';
const ORIGIN='https://agence-958-france.jmgeuring.chatgpt.site';
const ADMIN='https://2027.958.fr';
const PREFIX='/vitrine-958';
const SEND=new Set(['/api/rappel','/api/demande','/api/mesure','/api/retours']);
const common={'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'};
function unavailable() {
  return new Response('Le site revient dans un instant. Merci de réessayer.',{status:503,headers:{...common,'Content-Type':'text/plain; charset=utf-8','Retry-After':'60'}});
}
export default {
  async fetch(req: Request,env: Env): Promise<Response> {
    const url=new URL(req.url);
    const path=url.pathname;
    if(url.hostname==='www.958.fr'||url.protocol!=='https:') {
      url.protocol='https:';url.host='958.fr';url.port='';
      return Response.redirect(url.href,308);
    }
    const read=req.method==='GET'||req.method==='HEAD';
    if(url.origin!==SITE||path.startsWith('//')||/%(?:2f|5c|00|25)/i.test(path))return new Response(null,{status:404,headers:common});
    if(/^\/(?:suivi|apercu)(?:\/|$)/.test(path)&&read) {
      return new Response(null,{status:302,headers:{...common,Location:ADMIN+path+url.search}});
    }
    if(!read&&(req.method!=='POST'||!SEND.has(path)||req.headers.get('Origin')!==SITE))return new Response(null,{status:403,headers:common});
    if(path.startsWith('/api/')&&!SEND.has(path)&&path!=='/api/exemple')return new Response(null,{status:404,headers:common});
    if(!read&&Number(req.headers.get('Content-Length')||0)>32768)return new Response(null,{status:413,headers:common});
    const upstream=new URL(ORIGIN);
    upstream.pathname=PREFIX+path;
    upstream.search=url.search;
    const headers=new Headers();
    for(const k of ['Accept','Content-Type','Range','If-Range','If-None-Match','If-Modified-Since']){
      const v=req.headers.get(k); if(v)headers.set(k,v);
    }
    if(!read)headers.set('Origin',SITE);
    try{
      const answer=await fetch(upstream.toString(),{method:req.method,headers,redirect:'manual',body:read?null:req.body});
      if(answer.headers.get('X-958-Distribution')!=='v1'){
        if(answer.status===404||answer.status===403)return new Response(null,{status:answer.status,headers:common});
        return unavailable();
      }
      const code=Number(answer.headers.get('X-958-Code'));
      if(code!==answer.status&&!(code===503&&answer.status===200))return unavailable();
      const out=new Headers();
      for(const k of ['Content-Type','Content-Encoding','Content-Language','Content-Disposition','Content-Range','Accept-Ranges','ETag','Last-Modified','Vary','Retry-After','Content-Security-Policy','Referrer-Policy','X-Content-Type-Options','Permissions-Policy','X-Frame-Options']){
        const v=answer.headers.get(k); if(v)out.set(k,v);
      }
      const loc=answer.headers.get('Location');
      if(loc){
        const next=new URL(loc,SITE);
        if(next.origin!==SITE)return unavailable();
        out.set('Location',next.href);
      }
      const robots=answer.headers.get('X-958-Robots');
      if(robots&&robots!=='default')out.set('X-Robots-Tag',robots);
      const cache=read&&code===200&&!loc&&!path.startsWith('/api/')&&/\.(?:webp|avif|png|jpe?g|woff2?|mp3|m4a|svg|js|css|mp4)$/i.test(path);
      out.set('Cache-Control',cache?'public, max-age=900':'private, no-store');
      out.set('X-Content-Type-Options','nosniff');
      out.set('Referrer-Policy','strict-origin-when-cross-origin');
      out.set('Strict-Transport-Security','max-age=31536000');
      return new Response(req.method==='HEAD'||[204,205,304].includes(code)?null:answer.body,{status:code,headers:out});
    }catch{
      return unavailable();
    }
  }
};
