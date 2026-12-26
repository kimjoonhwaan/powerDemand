// 4개 API 연결 확인. 결과 코드와 건수만 출력한다(키는 출력하지 않는다).
import { existsSync } from 'node:fs';
import { ENDPOINTS, fetchItems } from '../server/kpx.js';

if (existsSync('.env')) process.loadEnvFile('.env');

let failed = 0;
for (const name of Object.keys(ENDPOINTS)) {
  try {
    const items = await fetchItems(name, 10);
    console.log(`OK   ${name}: ${items.length}건`);
  } catch (err) {
    failed += 1;
    console.log(`FAIL ${name}: ${err.message} ${err.cause?.code ?? ''}`);
  }
}
process.exitCode = failed ? 1 : 0;
