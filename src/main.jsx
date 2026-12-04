import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signInAnonymously, signOut, onAuthStateChanged, updateProfile
} from "firebase/auth";
import {
  addDoc, collection, doc, onSnapshot, orderBy, query, serverTimestamp,
  setDoc, updateDoc, deleteDoc, limit, getDocs
} from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { ref as storageRef, uploadBytes, getDownloadURL } from "firebase/storage";
import { auth, db, functions, storage } from "./firebase";
import "./style.css";

const code = () => Math.random().toString(36).slice(2, 8).toUpperCase();
function App() {
  const [user,setUser]=useState(null), [profile,setProfile]=useState(null);
  const [room,setRoom]=useState(""), [roomInput,setRoomInput]=useState("");
  const [email,setEmail]=useState(""), [password,setPassword]=useState("");
  const [adminCode,setAdminCode]=useState(""), [name,setName]=useState("");
  const [notice,setNotice]=useState(""), [theme,setTheme]=useState(localStorage.getItem("cb-theme")||"light");
  const [tab,setTab]=useState("chat"), [messages,setMessages]=useState([]), [people,setPeople]=useState([]);
  const [message,setMessage]=useState(""), [boards,setBoards]=useState([]), [board,setBoard]=useState("main");
  const [paths,setPaths]=useState([]), [tool,setTool]=useState("pen"), [color,setColor]=useState("#3157d5");
  const [width,setWidth]=useState(4), [notes,setNotes]=useState([]), [polls,setPolls]=useState([]);
  const [pollTitle,setPollTitle]=useState(""), [pollOptions,setPollOptions]=useState("Да,Нет");
  const [teacherEmail,setTeacherEmail]=useState(""), [teacherName,setTeacherName]=useState(""), [teacherPass,setTeacherPass]=useState("");
  const [hand,setHand]=useState(false), [media,setMedia]=useState(null), [recording,setRecording]=useState(false);
  const [files,setFiles]=useState([]);
  const canvas=useRef(null), drawing=useRef(false), current=useRef(null), mediaStream=useRef(null), recorder=useRef(null), chunks=useRef([]);
  const isAdmin=!!profile?.admin, isTeacher=isAdmin||!!profile?.teacher;

  useEffect(()=>onAuthStateChanged(auth,async u=>{
    setUser(u);
    if(u){const t=await u.getIdTokenResult(true);setProfile({name:u.displayName||(u.isAnonymous?"Гость":u.email),admin:!!t.claims.admin,teacher:!!t.claims.teacher,guest:u.isAnonymous});}
    else setProfile(null);
  }),[]);
  useEffect(()=>{document.documentElement.dataset.theme=theme;localStorage.setItem("cb-theme",theme)},[theme]);

  useEffect(()=>{
    const params=new URLSearchParams(location.search); const invite=params.get("room"); if(invite)setRoomInput(invite);
  },[]);
  useEffect(()=>{
    if(!user||!room)return;
    const q=query(collection(db,"rooms",room,"messages"),orderBy("createdAt","asc"),limit(200));
    return onSnapshot(q,s=>setMessages(s.docs.map(d=>({id:d.id,...d.data()}))));
  },[user,room]);
  useEffect(()=>{
    if(!user||!room)return;
    setDoc(doc(db,"rooms",room,"participants",user.uid),{name:profile?.name||"Гость",uid:user.uid,guest:user.isAnonymous,online:true,joinedAt:serverTimestamp()},{merge:true});
    return onSnapshot(collection(db,"rooms",room,"participants"),s=>setPeople(s.docs.map(d=>({id:d.id,...d.data()}))));
  },[user,room,profile?.name]);
  useEffect(()=>{
    if(!room)return;
    const unsub1=onSnapshot(collection(db,"rooms",room,"boards"),s=>setBoards(s.docs.map(d=>({id:d.id,...d.data()}))));
    return unsub1;
  },[room]);
  useEffect(()=>{
    if(!room||!board)return;
    return onSnapshot(doc(db,"rooms",room,"boards",board),s=>setPaths(s.data()?.paths||[]));
  },[room,board]);
  useEffect(()=>{
    if(!canvas.current)return;
    const c=canvas.current,ctx=c.getContext("2d");ctx.clearRect(0,0,c.width,c.height);
    paths.forEach(p=>{if(!p.points?.length)return;ctx.beginPath();ctx.strokeStyle=p.color;ctx.lineWidth=p.size;ctx.lineCap="round";ctx.lineJoin="round";ctx.moveTo(p.points[0].x,p.points[0].y);p.points.slice(1).forEach(v=>ctx.lineTo(v.x,v.y));ctx.stroke()});
  },[paths]);
  useEffect(()=>{
    if(!room)return;
    const un1=onSnapshot(collection(db,"rooms",room,"notes"),s=>setNotes(s.docs.map(d=>({id:d.id,...d.data()}))));
    const un2=onSnapshot(collection(db,"rooms",room,"polls"),s=>setPolls(s.docs.map(d=>({id:d.id,...d.data()}))));
    return ()=>{un1();un2()};
  },[room]);

  async function login(e){e.preventDefault();try{await signInWithEmailAndPassword(auth,email,password)}catch(x){setNotice(x.message)}}
  async function bootstrap(e){e.preventDefault();try{await createUserWithEmailAndPassword(auth,email,password);if(name)await updateProfile(auth.currentUser,{displayName:name});await httpsCallable(functions,"bootstrapAdmin")({code:adminCode});await auth.currentUser.getIdToken(true);location.reload()}catch(x){setNotice(x.message)}}
  async function guest(){try{await signInAnonymously(auth)}catch(x){setNotice(x.message)}}
  async function joinRoom(c=roomInput){const id=c.trim().toUpperCase();if(!id)return;await setDoc(doc(db,"rooms",id),{code:id,updatedAt:serverTimestamp()},{merge:true});setRoom(id);setBoard("main");}
  async function createRoom(){if(!isTeacher){setNotice("Создавать комнаты может преподаватель.");return}const id=code();await joinRoom(id);setNotice("Комната создана: "+id)}
  async function send(e){e.preventDefault();if(!message.trim())return;await addDoc(collection(db,"rooms",room,"messages"),{text:message.trim(),uid:user.uid,author:profile?.name||"Гость",createdAt:serverTimestamp()});setMessage("")}
  function coords(e){const r=canvas.current.getBoundingClientRect();return{x:(e.clientX-r.left)*canvas.current.width/r.width,y:(e.clientY-r.top)*canvas.current.height/r.height}}
  function down(e){if(tool!=="pen"&&tool!=="eraser")return;drawing.current=true;const p=coords(e);current.current={color:tool==="eraser"?"#ffffff":color,size:tool==="eraser"?width*5:width,points:[p]};setPaths(v=>[...v,current.current]);e.currentTarget.setPointerCapture(e.pointerId)}
  function move(e){if(!drawing.current)return;current.current={...current.current,points:[...current.current.points,coords(e)]};setPaths(v=>[...v.slice(0,-1),current.current])}
  async function up(){if(!drawing.current)return;drawing.current=false;await setDoc(doc(db,"rooms",room,"boards",board),{paths:current.current?undefined:paths,updatedAt:serverTimestamp()},{merge:true}).catch(()=>{});await setDoc(doc(db,"rooms",room,"boards",board),{paths,updatedAt:serverTimestamp()},{merge:true})}
  async function addBoard(){const id="board-"+code().toLowerCase();await setDoc(doc(db,"rooms",room,"boards",id),{title:"Доска "+(boards.length+1),paths:[],createdAt:serverTimestamp()});setBoard(id)}
  async function addNote(){const text=prompt("Текст заметки");if(text?.trim())await addDoc(collection(db,"rooms",room,"notes"),{text,author:profile?.name,color:"#fff2a8",createdAt:serverTimestamp(),uid:user.uid})}
  async function removeNote(id){if(isTeacher)await deleteDoc(doc(db,"rooms",room,"notes",id))}
  async function uploadFile(e){const f=e.target.files?.[0];if(!f)return;try{const r=storageRef(storage,`rooms/${room}/${Date.now()}-${f.name}`);await uploadBytes(r,f);const url=await getDownloadURL(r);await addDoc(collection(db,"rooms",room,"files"),{name:f.name,url,uid:user.uid,createdAt:serverTimestamp()});setNotice("Файл загружен")}catch(x){setNotice("Ошибка загрузки: "+x.message)}}
  useEffect(()=>{if(!room)return;return onSnapshot(collection(db,"rooms",room,"files"),s=>setFiles(s.docs.map(d=>({id:d.id,...d.data()}))))},[room]);
  async function createPoll(e){e.preventDefault();const opts=pollOptions.split(",").map(x=>x.trim()).filter(Boolean);if(!pollTitle.trim()||opts.length<2)return;await addDoc(collection(db,"rooms",room,"polls"),{title:pollTitle,options:opts,votes:{},createdAt:serverTimestamp(),author:profile.name});setPollTitle("")}
  async function vote(p,opt){await updateDoc(doc(db,"rooms",room,"polls",p.id),{[`votes.${user.uid}`]:opt})}
  async function raiseHand(){const next=!hand;setHand(next);await setDoc(doc(db,"rooms",room,"participants",user.uid),{hand:next},{merge:true})}
  async function createTeacher(e){e.preventDefault();try{await httpsCallable(functions,"createTeacher")({email:teacherEmail,password:teacherPass,name:teacherName});setNotice("Преподаватель создан. Передайте ему данные для входа.");setTeacherEmail("");setTeacherPass("");setTeacherName("")}catch(x){setNotice(x.message)}}
  async function toggleVideo(){try{if(mediaStream.current){mediaStream.current.getTracks().forEach(t=>t.stop());mediaStream.current=null;setMedia(null);return}mediaStream.current=await navigator.mediaDevices.getUserMedia({video:true,audio:true});setMedia(mediaStream.current)}catch(x){setNotice("Нет доступа к камере/микрофону: "+x.message)}}
  async function startRecording(){try{const stream=await navigator.mediaDevices.getDisplayMedia({video:true,audio:true});const rec=new MediaRecorder(stream);recorder.current=rec;chunks.current=[];rec.ondataavailable=e=>{if(e.data.size)chunks.current.push(e.data)};rec.onstop=async()=>{const blob=new Blob(chunks.current,{type:rec.mimeType||"video/webm"});const r=storageRef(storage,`rooms/${room}/recordings/${Date.now()}.webm`);await uploadBytes(r,blob);const url=await getDownloadURL(r);await addDoc(collection(db,"rooms",room,"files"),{name:"Запись урока.webm",url,uid:user.uid,createdAt:serverTimestamp()});stream.getTracks().forEach(t=>t.stop());setRecording(false)};rec.start();setRecording(true)}catch(x){setNotice("Запись не запущена: "+x.message)}}
  async function clearBoard(){if(!isTeacher)return;setPaths([]);await setDoc(doc(db,"rooms",room,"boards",board),{paths:[],updatedAt:serverTimestamp()},{merge:true})}\n  async function leave(){if(mediaStream.current)mediaStream.current.getTracks().forEach(t=>t.stop());await signOut(auth);setRoom("")}
  if(!user)return <main className="auth-wrap"><section className="auth-card"><div className="brand-mark">✦</div><h1>ClassBoard</h1><p className="muted">Интерактивная платформа для уроков</p><form onSubmit={login}><input type="email" placeholder="Email" value={email} onChange={e=>setEmail(e.target.value)} required/><input type="password" placeholder="Пароль" value={password} onChange={e=>setPassword(e.target.value)} required/><button className="primary">Войти</button></form><div className="or">Первый запуск: создать главного администратора</div><details><summary>Первичная настройка администратора</summary><form onSubmit={bootstrap}><input placeholder="Имя администратора" value={name} onChange={e=>setName(e.target.value)} required/><input type="email" placeholder="Email" value={email} onChange={e=>setEmail(e.target.value)} required/><input type="password" placeholder="Пароль" value={password} onChange={e=>setPassword(e.target.value)} minLength="8" required/><input placeholder="Секретный код администратора" value={adminCode} onChange={e=>setAdminCode(e.target.value)} required/><button className="primary">Создать администратора</button></form></details><div className="or">или</div><button className="secondary full" onClick={guest}>Войти как гость</button>{notice&&<p className="notice">{notice}</p>}<button className="theme-toggle" onClick={()=>setTheme(theme==="light"?"dark":"light")}>◐ Тема: {theme==="light"?"светлая":"тёмная"}</button></section></main>;
  if(!room)return <main className="lobby"><header className="topbar"><b>✦ ClassBoard</b><span>{profile?.name} · {isAdmin?"Администратор":isTeacher?"Преподаватель":"Гость"}</span><button className="quiet" onClick={()=>setTheme(theme==="light"?"dark":"light")}>◐</button><button className="quiet" onClick={leave}>Выйти</button></header><section className="lobby-content"><div className="hero-icon">▦</div><h1>Начнём урок?</h1><p className="muted">Создайте комнату или войдите по приглашению.</p><div className="room-actions">{isTeacher&&<button className="primary" onClick={createRoom}>＋ Создать комнату</button>}<div className="join"><input placeholder="Код комнаты" value={roomInput} onChange={e=>setRoomInput(e.target.value)}/><button className="secondary" onClick={()=>joinRoom()}>Войти</button></div></div>{isAdmin&&<details className="admin-box"><summary>Управление преподавателями</summary><form onSubmit={createTeacher}><input placeholder="Имя преподавателя" value={teacherName} onChange={e=>setTeacherName(e.target.value)} required/><input type="email" placeholder="Email преподавателя" value={teacherEmail} onChange={e=>setTeacherEmail(e.target.value)} required/><input type="password" placeholder="Временный пароль (8+ символов)" value={teacherPass} onChange={e=>setTeacherPass(e.target.value)} minLength="8" required/><button className="primary">＋ Создать преподавателя</button></form></details>}{notice&&<p className="notice">{notice}</p>}</section></main>;
  return <main className="app-shell"><header className="topbar"><b>✦ ClassBoard</b><span className="room-tag">Комната {room}</span><div className="top-actions"><span>{profile?.name}</span><button className="quiet" onClick={()=>setTheme(theme==="light"?"dark":"light")}>◐ {theme==="light"?"Светлая":"Тёмная"}</button><button className="quiet" onClick={leave}>Выйти</button></div></header>
    <nav className="toolbar"><button className={tool==="pen"?"selected":""} onClick={()=>setTool("pen")}>✎ Рисовать</button><button className={tool==="eraser"?"selected":""} onClick={()=>setTool("eraser")}>⌫ Ластик</button><label className="color-pick">Цвет <input type="color" value={color} onChange={e=>setColor(e.target.value)}/></label><label className="range">Толщина <input type="range" min="1" max="18" value={width} onChange={e=>setWidth(+e.target.value)}/></label><select value={board} onChange={e=>setBoard(e.target.value)}>{[{id:"main",title:"Основная доска"},...boards].filter((v,i,a)=>a.findIndex(x=>x.id===v.id)===i).map(b=><option key={b.id} value={b.id}>{b.title||b.id}</option>)}</select>{isTeacher&&<button onClick={addBoard}>＋ Новая доска</button>}<button onClick={addNote}>＋ Стикер</button><label className="upload-btn">↑ Файл<input type="file" accept=".pdf,image/*" onChange={uploadFile}/></label><button onClick={raiseHand}>{hand?"✋ Рука поднята":"✋ Поднять руку"}</button>{isTeacher&&<button onClick={clearBoard}>Очистить доску</button>}</nav>
    <div className="workspace"><section className="board-panel"><div className="board-head"><b>{boards.find(b=>b.id===board)?.title||"Основная доска"}</b><span>Совместная доска в реальном времени</span></div><div className="canvas-wrap"><canvas ref={canvas} width="1400" height="900" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}/>{notes.map(n=><div className="sticky" key={n.id} style={{background:n.color}}><button onClick={()=>removeNote(n.id)}>×</button>{n.text}<small>{n.author}</small></div>)}</div><div className="board-foot">Рисуйте мышью или пальцем · Доски доступны участникам комнаты</div></section>
    <aside className="side-panel"><div className="side-tabs">{[["chat","Чат"],["people","Люди"],["polls","Опросы"],["files","Файлы"],["call","Видео"]].map(([v,l])=><button className={tab===v?"active":""} onClick={()=>setTab(v)} key={v}>{l}</button>)}</div>
    {tab==="chat"&&<><div className="chat-list">{messages.map(m=><div className="chat-message" key={m.id}><b>{m.author}</b><p>{m.text}</p></div>)}</div><form className="chat-form" onSubmit={send}><input placeholder="Сообщение…" value={message} onChange={e=>setMessage(e.target.value)}/><button className="primary">➤</button></form></>}
    {tab==="people"&&<div className="people-list">{people.map(p=><div className="person" key={p.id}><span className="avatar">{(p.name||"?")[0]}</span><div><b>{p.name}</b><small>{p.guest?"Гость":"Участник"} {p.hand?"· ✋ Поднята рука":""}</small></div></div>)}</div>}
    {tab==="polls"&&<div className="feature-pane">{isTeacher&&<form onSubmit={createPoll}><input placeholder="Вопрос опроса" value={pollTitle} onChange={e=>setPollTitle(e.target.value)}/><input placeholder="Варианты через запятую" value={pollOptions} onChange={e=>setPollOptions(e.target.value)}/><button className="primary">Создать опрос</button></form>}{polls.map(p=><div className="poll" key={p.id}><b>{p.title}</b>{p.options.map(o=><button className="poll-option" key={o} onClick={()=>vote(p,o)}>{o} <small>{Object.values(p.votes||{}).filter(v=>v===o).length}</small></button>)}</div>)}</div>}
    {tab==="files"&&<div className="feature-pane"><label className="upload-btn wide">Загрузить PDF или изображение<input type="file" accept=".pdf,image/*" onChange={uploadFile}/></label>{files.map(f=><a className="file-link" href={f.url} target="_blank" rel="noreferrer">↗ {f.name}</a>)}</div>}
    {tab==="call"&&<div className="feature-pane"><p className="muted">Локальный предпросмотр камеры и микрофона. Для звонков между участниками потребуется настроить WebRTC-сигнализацию и TURN-сервер.</p><button className="primary" onClick={toggleVideo}>{media?"Выключить камеру/микрофон":"Включить камеру и микрофон"}</button>{media&&<video autoPlay muted playsInline ref={el=>{if(el&&media)el.srcObject=media}}/>}<button className="secondary" onClick={recording?()=>recorder.current?.stop():startRecording}>{recording?"Остановить запись":"● Записать экран урока"}</button></div>}
    </aside></div>
  </main>;
}
async function clearBoard(){/* placeholder */}
createRoot(document.getElementById("root")).render(<App/>);
