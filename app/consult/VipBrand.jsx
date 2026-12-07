"use client";
import Link from "next/link";
import {useCallback,useEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {createClient} from "../lib/supabase/client";
import Consult from "./Consult";
import MessengerWindow from "./MessengerWindow";
export default function VipBrand(){
  const [mode,setMode]=useState("closed"),trigger=useRef(null);
  const [userId,setUserId]=useState(null);
  useEffect(()=>{
    const db=createClient();
    const {data:{subscription}}=db.auth.onAuthStateChange((_event,session)=>{
      setUserId(session?.user.id??null);
      if(!session)setMode("closed");
    });
    return ()=>subscription.unsubscribe();
  },[]);
  const [role,setRole]=useState(null);
  useEffect(()=>{
    let live=true;
    setMode("closed");
    setRole(null);
    if(userId){
      const db=createClient();
      async function checkRole(){
        const {data,error}=await db.from("dosa_chat_advisers").select("user_id")
          .eq("user_id",userId).eq("active",true).maybeSingle();
        if(!live || error)return;
        setRole({id:userId,adviser:Boolean(data)});
        if(sessionStorage.getItem("consult-return")===location.pathname){
          sessionStorage.removeItem("consult-return");
          if(!data)setMode("open");
        }
      }
      checkRole();
    }
    return ()=>{live=false;};
  },[userId]);
  const customer=Boolean(userId && role?.id===userId && !role.adviser);
  const close=useCallback(()=>{setMode("closed");trigger.current?.focus();},[]);
  return <>
    <div data-unse-brand-home="true" className="flex shrink-0 items-center gap-2">
      <Link href="/home" aria-label="운세인사이트 메인으로"
        className="flex min-h-11 w-[132px] shrink-0 items-center rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 sm:w-[178px] 2xl:w-[216px]">
        <img src="/brand/unseinsight-logo.svg" width={864} height={184} alt="" className="block h-auto w-full" />
      </Link>
      <button ref={trigger} disabled={!customer} type="button"
        aria-label="도사님 VIP 상담 열기" aria-expanded={mode==="open"} title="도사님 VIP 상담"
        className="shrink-0 whitespace-nowrap rounded-full border border-indigo-200 px-2 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-50 disabled:hidden"
        onClick={()=>setMode("open")}>
        VIP 상담
      </button>
    </div>
    {customer && mode!=="closed" && <MessengerWindow key={userId} title="운세인사이트 · 상담 메신저"
      minimized={mode==="min"} onMinimize={()=>setMode("min")} onClose={close}>
      <Consult view="customer" embedded onRequestComplete={close} visible={mode==="open"}/>
    </MessengerWindow>}
    {customer && mode==="min" && createPortal(
      <button type="button" className="vipRestore" onClick={()=>setMode("open")}>도사님 상담 열기</button>,document.body)}
  </>;
}
