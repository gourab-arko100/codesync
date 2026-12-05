import {expect,test} from 'vitest';
import {allowedWebOrigins,stagingAllows,stagingRestricted,validWebsocketUrl} from '@codesync/shared';

test('staging access requires an exact configured Clerk identity and fails closed on malformed settings',()=>{
  const env={CODESYNC_STAGING_MODE:'true',CODESYNC_STAGING_USER_IDS:' user_owner , user_editor '};
  expect(stagingAllows('user_owner',env)).toBe(true);
  expect(stagingAllows('user_editor',env)).toBe(true);
  for(const user of [null,'user','user_editor_other','USER_OWNER'])expect(stagingAllows(user,env)).toBe(false);
  expect(stagingAllows('user_owner',{CODESYNC_STAGING_MODE:'true'})).toBe(false);
  expect(stagingAllows('user_owner',{...env,CODESYNC_STAGING_MODE:'TRUE'})).toBe(false);
  expect(stagingRestricted({CODESYNC_STAGING_MODE:''})).toBe(true);
  expect(stagingAllows('user_owner',{})).toBe(true);
});

test('hosted realtime addresses require secure canonical endpoints and exact origins',()=>{
  expect(allowedWebOrigins('https://staging.example.com, http://localhost:3000')).toEqual(['https://staging.example.com','http://localhost:3000']);
  for(const invalid of ['*','https://example.com/path','https://example.com/','http://app.example.com','https://user@app.example.com',''])expect(()=>allowedWebOrigins(invalid)).toThrow('ALLOWED_ORIGINS');
  expect(validWebsocketUrl('wss://codesync-staging.onrender.com/documents')).toBe(true);
  expect(validWebsocketUrl('ws://localhost:1234/documents')).toBe(true);
  for(const invalid of ['ws://codesync-staging.onrender.com/documents','https://api.example.com/documents','wss://api.example.com/events','wss://api.example.com/documents?token=test'])expect(validWebsocketUrl(invalid)).toBe(false);
});
