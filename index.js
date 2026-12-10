import 'dotenv/config'; import express from 'express'; import cors from 'cors'; import bcrypt from 'bcryptjs'; import jwt from 'jsonwebtoken'; import rateLimit from 'express-rate-limit'; import QRCode from 'qrcode'; import {createServer} from 'node:http'; import {Server} from 'socket.io'; import {PrismaClient} from '@prisma/client'; import {sendWhatsApp} from './whatsapp.js';
const db=new PrismaClient(), app=express(), server=createServer(app), io=new Server(server,{cors:{origin:process.env.CLIENT_ORIGIN||'http://localhost:5173'}});
app.use(cors({origin:process.env.CLIENT_ORIGIN||'http://localhost:5173'})); app.use(express.json({limit:'100kb'})); app.use('/api/bookings',rateLimit({windowMs:60000,limit:20}));
const day=v=>{const d=new Date(v);if(isNaN(d))throw Error('Invalid date');return new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()))}, end=d=>new Date(d.getTime()+86400000), label=n=>'T-'+String(n).padStart(3,'0');
function guard(req,res,next){try{req.user=jwt.verify((req.headers.authorization||'').replace(/^Bearer /,''),process.env.JWT_SECRET);next()}catch{res.status(401).json({error:'Login required'})}}
const include={patient:true,doctor:true,notification:true};
app.get('/api/health',(_,r)=>r.json({ok:true}));
app.get('/api/doctors',async(_,r)=>r.json(await db.doctor.findMany({where:{active:true}})));
app.get('/api/settings',async(_,r)=>r.json(await db.clinicSettings.findUnique({where:{id:'default'}})||{clinicName:'Smart Clinic'}));
async function notify(id){const a=await db.appointment.findUnique({where:{id},include});try{const out=await sendWhatsApp(a);const n=await db.notification.update({where:{appointmentId:id},data:out.ok?{status:'SENT',providerId:out.id,sentAt:new Date(),error:null}:{status:'FAILED',error:out.error}});io.emit('notification-updated',{id,status:n.status,error:n.error})}catch(e){await db.notification.update({where:{appointmentId:id},data:{status:'FAILED',error:e.message}})}}
app.post('/api/bookings',async(req,res)=>{try{
 const {name,phone,doctorId,appointmentType,appointmentDate,reason,idempotencyKey}=req.body;
 if(!name?.trim()||!/^\+?[0-9 ()-]{8,20}$/.test(phone||'')||!doctorId||!appointmentType||!appointmentDate||!idempotencyKey)return res.status(400).json({error:'Complete all required fields with a valid phone number.'});
 const old=await db.appointment.findUnique({where:{idempotencyKey},include});if(old)return res.json(old);
 const date=day(appointmentDate), doctor=await db.doctor.findFirst({where:{id:doctorId,active:true}});if(!doctor)return res.status(400).json({error:'Doctor unavailable'});
 const settings=await db.clinicSettings.findUnique({where:{id:'default'}});
 const a=await db.$transaction(async tx=>{const c=await tx.dailyCounter.upsert({where:{doctorId_appointmentDate:{doctorId,appointmentDate:date}},update:{value:{increment:1}},create:{doctorId,appointmentDate:date,value:1}});
 if(c.value>(settings?.dailyTokenLimit||100))throw Error('Daily token limit reached');
 const p=await tx.patient.create({data:{name:name.trim(),phone:phone.trim()}});
 const x=await tx.appointment.create({data:{patientId:p.id,doctorId,tokenSequence:c.value,tokenNumber:label(c.value),appointmentDate:date,appointmentType,reason:reason?.trim()||null,idempotencyKey},include});
 await tx.queueHistory.create({data:{appointmentId:x.id,action:'BOOKED',actor:'PATIENT'}});return x;
 },{isolationLevel:'Serializable'});
 await db.notification.create({data:{appointmentId:a.id}});io.emit('booking-created',a);await notify(a.id);
 res.status(201).json(await db.appointment.findUnique({where:{id:a.id},include}));
 }catch(e){res.status(400).json({error:e.message||'Booking failed'})}});
app.get('/api/queue/:doctorId',async(req,res)=>{const d=day(req.query.date||new Date()),a=await db.appointment.findMany({where:{doctorId:req.params.doctorId,appointmentDate:{gte:d,lt:end(d)}},include,orderBy:{tokenSequence:'asc'}});res.json({appointments:a,serving:a.find(x=>x.status==='SERVING'),waiting:a.filter(x=>x.status==='WAITING')})});
app.post('/api/admin/login',async(req,res)=>{const u=await db.receptionist.findUnique({where:{email:req.body.email||''}});if(!u||!await bcrypt.compare(req.body.password||'',u.passwordHash))return res.status(401).json({error:'Invalid login'});res.json({token:jwt.sign({sub:u.id,role:u.role},process.env.JWT_SECRET,{expiresIn:'8h'})})});
app.get('/api/admin/appointments',guard,async(req,res)=>{const d=day(req.query.date||new Date());res.json(await db.appointment.findMany({where:{appointmentDate:{gte:d,lt:end(d)}},include,orderBy:[{doctor:{name:'asc'}},{tokenSequence:'asc'}]}))});
app.post('/api/admin/call-next/:doctorId',guard,async(req,res)=>{const d=day(req.body.date||new Date()),a=await db.appointment.findFirst({where:{doctorId:req.params.doctorId,appointmentDate:d,status:'WAITING'},orderBy:{tokenSequence:'asc'}});if(!a)return res.status(404).json({error:'No waiting patients'});const x=await db.$transaction(async tx=>{await tx.appointment.updateMany({where:{doctorId:a.doctorId,appointmentDate:d,status:'SERVING'},data:{status:'COMPLETED'}});const z=await tx.appointment.update({where:{id:a.id},data:{status:'SERVING'},include});await tx.queueHistory.create({data:{appointmentId:a.id,action:'SERVING',actor:req.user.sub}});return z});io.emit('queue-updated',x);res.json(x)});
app.post('/api/admin/appointments/:id/status',guard,async(req,res)=>{if(!['SERVING','COMPLETED','SKIPPED','CANCELLED'].includes(req.body.status))return res.status(400).json({error:'Invalid status'});const x=await db.appointment.update({where:{id:req.params.id},data:{status:req.body.status},include});await db.queueHistory.create({data:{appointmentId:x.id,action:req.body.status,actor:req.user.sub}});io.emit('queue-updated',x);res.json(x)});
app.get('/api/admin/qr',guard,async(_,res)=>res.json({dataUrl:await QRCode.toDataURL(process.env.PUBLIC_BOOKING_URL||'http://localhost:5173')}));
server.listen(process.env.PORT||4000,()=>console.log('Clinic API running'));
