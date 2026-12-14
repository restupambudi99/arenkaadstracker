export function labelClosingValue(thread: Array<{outgoing: boolean; text: string}>): number | null;
export function labelClosingDetails(thread: Array<{id?:string; outgoing:boolean; text:string}>): {value:number;messageId:string|null}|null;
