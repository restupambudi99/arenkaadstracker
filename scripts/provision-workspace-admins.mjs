// Administrative CLI only. Accept credentials on stdin; never print or commit them.
import {pbkdf2Sync,randomBytes,randomUUID} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
let raw='';for await(const part of process.stdin)raw+=part;
const {owner_email,emails,password}=JSON.parse(raw);
if(typeof password!=='string'||password.length<8||password.length>128||!Array.isArray(emails)||!emails.includes(owner_email)||emails.some(x=>typeof x!=='string'||!/^[^\s@']+@[^\s@']+\.[^\s@']+$/.test(x)))throw Error('Invalid provisioning input');
const quote=value=>"'"+String(value).replaceAll("'","''")+"'";
const sql=[];
for(const email of new Set(emails.map(x=>x.trim().toLowerCase()))){
  const salt=randomBytes(16),hash=salt.toString('base64url')+':'+pbkdf2Sync(password,salt,100000,32,'sha256').toString('base64url');
  sql.push(`INSERT INTO users(id,email,password_hash) VALUES(${quote(randomUUID())},${quote(email)},${quote(hash)}) ON CONFLICT(email) DO UPDATE SET password_hash=excluded.password_hash,session_version=users.session_version+1;`);
  sql.push(`INSERT OR IGNORE INTO workspace_admins(workspace_id,user_id) SELECT w.id,u.id FROM workspaces w JOIN users owner ON owner.id=w.owner_id JOIN users u ON u.email=${quote(email)} WHERE owner.email=${quote(owner_email)};`);
  sql.push(`UPDATE password_reset_tokens SET used_at=CURRENT_TIMESTAMP WHERE used_at IS NULL AND user_id=(SELECT id FROM users WHERE email=${quote(email)});`);
}
await mkdir('.wrangler',{recursive:true});
await writeFile('.wrangler/provision-admins.sql',sql.join('\n'),{mode:0o600});
console.log('SQL provisioning prepared. Apply with Wrangler, then remove the temporary SQL file.');
