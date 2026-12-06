export function addressContext(thread:any[]):any;
export function addressProblems(reply:string,context:any):string[];
export function postalReference(context:any,shipping?:any,fetcher?:typeof fetch):Promise<any>;
