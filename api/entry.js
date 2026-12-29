const handle=require('../server');
module.exports=(req,res)=>{
  const requested=new URL(req.url,'http://localhost');
  const route=requested.searchParams.get('_route');
  if(route) req.url=route;
  return handle(req,res);
};
