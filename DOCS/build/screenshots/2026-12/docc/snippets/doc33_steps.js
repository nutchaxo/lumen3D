await menuOpen(3, 11, 16);     // Process > Batch > Macro…
await S.sleep(1200);
await p.locator('.ij-mac-batch-path').nth(0).fill('/tmp/in/');
await p.locator('.ij-mac-batch-path').nth(1).fill('/tmp/out/');
const fmt = p.locator('.ij-mac-batch select').nth(0);
await fmt.selectOption({label:'TIFF'});
await p.locator('.ij-mac-batch select').nth(1).selectOption({index: 4}); // Gaussian Blur snippet
await S.sleep(500);
return await p.evaluate(()=>({code: document.querySelector('.ij-mac-batch-code').value, fmt: document.querySelector('.ij-mac-batch select').value, opts:[...document.querySelectorAll('.ij-mac-batch select')[1].options].map(o=>o.textContent)}));
