await winClose(logT);
await S.sleep(400);
await p.locator('.ij-mac-files-changes button').first().click();
await S.sleep(1500);
await p.screenshot({path: OUT+'ff2.png'});
return await p.evaluate(()=>[...document.querySelectorAll('.ij-mac-files-changes > *')].map(e=>e.tagName+'|'+e.className+'|'+e.textContent.trim()));
