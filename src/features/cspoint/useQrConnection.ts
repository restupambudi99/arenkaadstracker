import {useCallback,useEffect,useRef,useState} from 'react';
import {csApi,errorMessage} from './api';

export type NumberSlot={id:string;label:string;phone:string;status:string;notice?:string;lastClose?:{code:number|null;at:number;reason:string}|null};
type QrConnection={configured:boolean;numbers:NumberSlot[];loading:boolean;error:string};

// Inbox, Sessions and CSPoint all read the same workspace gateway and number slots.
export function useQrConnection() {
  const [connection,setConnection]=useState<QrConnection>({configured:false,numbers:[],loading:true,error:''});
  const request=useRef<AbortController|null>(null);
  const reload=useCallback(async()=>{
    request.current?.abort();
    const controller=new AbortController();request.current=controller;
    const options={signal:controller.signal};
    try {
      const settings=await csApi<{gateway_url:string;has_gateway_token:boolean}>('/settings',options);
      if(controller.signal.aborted)return;
      const configured=!!settings.gateway_url&&settings.has_gateway_token;
      if(!configured){setConnection({configured:false,numbers:[],loading:false,error:''});return;}
      setConnection(value=>({...value,configured:true}));
      const result=await csApi<{numbers:NumberSlot[]}>('/gateway/numbers',options);
      if(!controller.signal.aborted)setConnection({configured:true,numbers:result.numbers,loading:false,error:''});
    }catch(error){if(!controller.signal.aborted)setConnection(value=>({...value,loading:false,error:errorMessage(error)}));}
  },[]);
  useEffect(()=>{
    const update=()=>{if(document.visibilityState==='visible')void reload();};
    void reload();
    const timer=setInterval(update,10000);
    window.addEventListener('focus',update);document.addEventListener('visibilitychange',update);
    return()=>{clearInterval(timer);window.removeEventListener('focus',update);document.removeEventListener('visibilitychange',update);request.current?.abort();};
  },[reload]);
  return {...connection,reload};
}
