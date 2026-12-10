export async function sendWhatsApp(a) {
 const e=process.env;
 if(!e.WHATSAPP_TOKEN||!e.WHATSAPP_PHONE_NUMBER_ID||!e.RECEPTIONIST_WHATSAPP||!e.WHATSAPP_TEMPLATE_NAME) return {ok:false,error:'WhatsApp credentials/template not configured'};
 const fmt=(d,opts)=>new Intl.DateTimeFormat('en-IN',opts).format(d);
 const r=await fetch(`https://graph.facebook.com/${e.WHATSAPP_API_VERSION||'v23.0'}/${e.WHATSAPP_PHONE_NUMBER_ID}/messages`,{method:'POST',headers:{Authorization:`Bearer ${e.WHATSAPP_TOKEN}`,'Content-Type':'application/json'},body:JSON.stringify({messaging_product:'whatsapp',to:e.RECEPTIONIST_WHATSAPP,type:'template',template:{name:e.WHATSAPP_TEMPLATE_NAME,language:{code:e.WHATSAPP_TEMPLATE_LANGUAGE||'en_US'},components:[{type:'body',parameters:[a.patient.name,a.patient.phone,a.tokenNumber,a.doctor.name,fmt(a.appointmentDate,{dateStyle:'medium'}),fmt(a.createdAt,{timeStyle:'short'})].map(text=>({type:'text',text:String(text)}))}]}})});
 const data=await r.json().catch(()=>({})); return r.ok?{ok:true,id:data.messages?.[0]?.id}:{ok:false,error:data.error?.message||`Meta API ${r.status}`};
}
