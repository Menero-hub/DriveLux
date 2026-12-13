import { run } from '../../database/connection.mjs';
import { safeText } from '../../shared/validation.mjs';
export const adminAudit = (user, action, id, detail = '') => run('INSERT INTO audit_log(user_id,action,object_id,detail) VALUES(?,?,?,?)', user.id, action, String(id), safeText(detail, 2000));
