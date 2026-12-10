import 'dotenv/config'; import {PrismaClient} from '@prisma/client'; import bcrypt from 'bcryptjs';
const p=new PrismaClient();
await p.receptionist.upsert({where:{email:'admin@clinic.local'},update:{},create:{name:'Clinic Admin',email:'admin@clinic.local',passwordHash:await bcrypt.hash('ChangeMe123!',12)}});
for (const d of [{name:'Dr. Sharma',specialty:'General Physician'},{name:'Dr. Mehta',specialty:'Dermatology'}]) if(!await p.doctor.findFirst({where:{name:d.name}})) await p.doctor.create({data:d});
await p.clinicSettings.upsert({where:{id:'default'},update:{},create:{id:'default',clinicName:'Smart Clinic'}});
await p.$disconnect();
