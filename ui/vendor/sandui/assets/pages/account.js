/* Account & Feed page. */

function claimDailyCredits() {
  const counter = document.getElementById('creditCounter');
  if (!counter) return;
  counter.innerText = parseInt(counter.innerText, 10) + 25;
  const banner = document.getElementById('dailyCreditsBanner');
  if (banner) {
    banner.style.opacity = '0.45';
    banner.style.pointerEvents = 'none';
  }
  showToast('+25 daily credits added to your account!', 'petal');
}

function removeFeedItem(btn) {
  const row = btn.closest('.feed-item');
  if (!row) return;
  row.remove();
  const remaining = document.querySelectorAll('.feed-item').length;
  const counter = document.getElementById('notifCounter');
  if (counter) counter.innerText = remaining;
  showToast('Activity item dismissed', 'lavender');
}

function clearAllNotifications() {
  const feed = document.getElementById('activityFeed');
  if (feed) feed.innerHTML = '<div class="py-6 text-center text-xs text-sand-muted">No recent activity</div>';
  const counter = document.getElementById('notifCounter');
  if (counter) counter.innerText = '0';
  showToast('Activity feed cleared', 'lavender');
}
