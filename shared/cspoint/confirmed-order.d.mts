export type ConfirmedOrder = {name:string;address:string;product_name:string;quantity:number;value:number;confirmation_key:string};
export function confirmedOrder(thread:Array<{id:string;text:string;outgoing:boolean;source?:string}>,options?:Record<string,unknown>):ConfirmedOrder|null;
