// Recorder: open, Gaussian Blur (Process > Filters > Gaussian Blur), Threshold (Image > Adjust > Threshold)
await winClose(edT);
await menuOpen(MENU_PLUGINS, 0, 6+5);   // Record…
await S.sleep(800);
await menuOpen(3, 10, 16+1);            // Process > Filters > Gaussian Blur…
await S.sleep(1200);
await p.locator('button.ij-btn--primary', {hasText:/^OK$/}).first().click();
await S.sleep(3500);
await menuOpen(2, 1, 15+3);             // Image > Adjust > Threshold…
await S.sleep(2500);
return await p.evaluate(()=>[...document.querySelectorAll('.ij-window-title')].map(t=>t.textContent.trim()));
