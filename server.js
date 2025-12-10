require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const QRCode = require('qrcode');
const mongoose = require('mongoose');
const app = express();
app.use(cors());
app.use(bodyParser.json({limit:'5mb'}));
const PORT = process.env.PORT || 5001;
const useMemory = !process.env.MONGODB_URI;

let Event, Booking;
if(!useMemory){
  const eventSchema = new mongoose.Schema({title:String, description:String,date:String,venue:String,seats:Number,createdAt:{type:Date,default:Date.now}});
  const bookingSchema = new mongoose.Schema({eventId:String,name:String,email:String,qr:String,createdAt:{type:Date,default:Date.now}});
  Event = mongoose.model('Event', eventSchema);
  Booking = mongoose.model('Booking', bookingSchema);
  mongoose.connect(process.env.MONGODB_URI, {useNewUrlParser:true, useUnifiedTopology:true}).then(()=> console.log('MongoDB connected')).catch(err=>{console.error(err); process.exit(1)});
} else {
  console.log('Running with in-memory fallback (no MONGODB_URI)');
  const events = [
    {id:'e1', title:'Indie Music Night', description:'Live indie bands', date:'2025-12-20', venue:'Blue Hall', seats:30},
    {id:'e2', title:'Tech Talk: MERN', description:'MERN best practices', date:'2026-01-10', venue:'Auditorium', seats:50}
  ];
  const bookings = [];
  Event = {
    async find(){ return events; },
    async create(obj){ events.push(obj); return obj; },
    async findById(id){ return events.find(e=> e.id===id || e._id===id); },
    async findByIdAndUpdate(id, upd){ const e = events.find(x=> x.id===id || x._id===id); if(!e) return null; Object.assign(e, upd); return e; }
  };
  Booking = {
    async create(obj){ bookings.push(obj); return obj; },
    async find(){ return bookings; }
  };
}

// Routes
app.get('/api/events', async (req,res)=>{
  const list = await Event.find();
  res.json(list);
});

app.post('/api/events', async (req,res)=>{
  if(req.headers['x-admin']!=='true') return res.status(403).json({error:'Admin only'});
  const {title,description,date,venue,seats} = req.body;
  const ev = await Event.create({title,description,date,venue,seats});
  res.json(ev);
});

app.post('/api/book', async (req,res)=>{
  const {eventId,name,email} = req.body;
  if(!name || !email) return res.status(400).json({error:'Missing fields'});
  const ev = await Event.findById(eventId) || (await Event.find()).find(x=> x.id===eventId || x._id===eventId);
  if(!ev) return res.status(404).json({error:'Event not found'});
  if(ev.seats <= 0) return res.status(400).json({error:'Sold out'});
  ev.seats = (ev.seats || 0) - 1;
  const payload = {eventId, name, email, createdAt: new Date().toISOString()};
  const qrData = 'TICKET|'+(Math.random().toString(36).slice(2,9)).toUpperCase();
  const booking = await Booking.create({eventId,name,email,qr:qrData});
  // generate QR image data URL
  const qrURL = await QRCode.toDataURL(qrData);
  res.json({success:true, booking:{...booking, qrImage: qrURL}});
});

app.get('/api/bookings', async (req,res)=>{
  const list = await Booking.find();
  res.json(list);
});

// Serve frontend in production
const path = require('path');
app.use(express.static(path.join(__dirname,'../frontend/dist')));
app.get('*', (req,res)=> res.sendFile(path.join(__dirname,'../frontend/dist/index.html')));

app.listen(PORT, ()=> console.log('Smart Event Booking backend running on', PORT));
