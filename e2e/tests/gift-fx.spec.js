// 3D hediye animasyonu (hareketli WebP) odadaki kişinin ekranında oynar ve bitince kalkar.
import { test, expect } from '@playwright/test';

const API = '/api/v1';

test('odada gönderilen gül 3D animasyonla oynar, bitince ekrandan kalkar', async ({ page, request }) => {
  const guest = async () => {
    const data = await (await request.post(`${API}/auth/guest`)).json();
    return { ...data, headers: { Authorization: `Bearer ${data.access_token}` } };
  };
  const host = await guest();
  const sender = await guest();
  const room = await (await request.post(`${API}/rooms`, { headers: host.headers, data: { title: 'Animasyon odası' } })).json();
  await page.addInitScript(([a, r]) => {
    localStorage.setItem('muti_access_token', a);
    localStorage.setItem('muti_refresh_token', r);
  }, [host.access_token, host.refresh_token]);
  page.on('pageerror', (error) => { throw error; });
  await page.goto(`/#/room/${room.id}`);
  await expect(page.locator('#listener-count')).toHaveText('1');
  await request.post(`${API}/wallet/purchase`, { headers: sender.headers, data: { package_id: 6 } });
  // Hediyeyi yalnızca odadaki gönderebilir: gönderen de odaya bağlanır
  await page.evaluate(([id, token]) => new Promise((resolve) => {
    window.senderSocket = new WebSocket(`${location.origin.replace('http', 'ws')}/ws/rooms/${id}?token=${token}`);
    window.senderSocket.onmessage = resolve;
  }), [room.id, sender.access_token]);
  const sent = await request.post(`${API}/gifts/send`, { headers: sender.headers, data: { receiver_id: host.user.id, gift_id: 1, room_id: room.id } });
  expect(sent.ok(), await sent.text()).toBeTruthy();
  const image = page.locator('.fx-box img');
  await expect(image).toBeVisible();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: '.tmp/gift-rose.png' });
  await expect(image).toHaveCount(0);
});
