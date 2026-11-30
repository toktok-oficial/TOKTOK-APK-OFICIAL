(function () {
  var KEY = 'toktok_module_theme';
  var root = document.documentElement;
  var script = document.currentScript;
  var fallback = (script && script.getAttribute('data-default')) || 'dark';
  var mode = fallback;
  try {
    var saved = localStorage.getItem(KEY);
    if (saved === 'light' || saved === 'dark') mode = saved;
  } catch (e) {}

  var SUN = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  var MOON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
  var button;

  function apply() {
    root.classList.toggle('tt-light', mode === 'light');
    root.classList.toggle('tt-dark', mode === 'dark');
    if (button) {
      button.innerHTML = mode === 'dark' ? SUN : MOON;
      button.setAttribute('aria-label', mode === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro');
    }
  }

  var HELP_PHONE = '59165640001';
  var PARTNER_PHONE = '59165640004';
  var HELP_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/></svg>';
  var PARTNER_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m11 17 2 2a1 1 0 1 0 3-3"/><path d="m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4"/><path d="m21 3 1 11h-2"/><path d="M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3"/><path d="M3 4h8"/></svg>';

  function moduleName(nav) {
    var label = nav && nav.querySelector('.tt-module-nav-title span, strong span');
    var name = (label && label.textContent.trim()) || (script && script.getAttribute('data-module')) || 'TokTok';
    return name;
  }

  function whatsappLink(phone, text) {
    return 'https://wa.me/' + phone + '?text=' + encodeURIComponent(text);
  }

  function contactButton(className, label, icon, phone, text) {
    var a = document.createElement('a');
    a.className = className;
    a.href = whatsappLink(phone, text);
    a.target = '_blank';
    a.rel = 'noopener';
    a.title = label;
    a.setAttribute('aria-label', label);
    a.innerHTML = icon;
    return a;
  }

  function contactButtons(className, name) {
    return [
      contactButton(className, 'Ayuda por WhatsApp', HELP_ICON, HELP_PHONE,
        'Hola, necesito ayuda con el módulo ' + name + ' de TokTok.'),
      contactButton(className, 'Quiero ser socio', PARTNER_ICON, PARTNER_PHONE,
        'Hola, quiero ser mayorista (socio de TokTok) del módulo ' + name + '.')
    ];
  }

  function mountShop() {
    var cart = document.getElementById('open-cart');
    if (!cart || !cart.parentNode) return false;
    contactButtons('shop-cart tt-shop-contact', 'Tienda').forEach(function (b) {
      cart.parentNode.insertBefore(b, cart);
    });
    return true;
  }

  function mount() {
    if (mountShop()) return;
    var nav = document.querySelector('.tt-module-nav') || document.querySelector('.rewards-page .header-inner');
    if (!nav) return;
    var contacts = contactButtons('tt-module-action', moduleName(nav));
    var existing = document.getElementById('themeBtn');
    if (existing) {
      contacts.forEach(function (b) { existing.parentNode.insertBefore(b, existing); });
      return;
    }
    button = document.createElement('button');
    button.type = 'button';
    button.id = 'ttThemeBtn';
    button.className = 'tt-module-action';
    button.addEventListener('click', function () {
      mode = mode === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem(KEY, mode); } catch (e) {}
      apply();
    });
    var wrap = document.createElement('div');
    wrap.className = 'tt-module-actions';
    var last = nav.lastElementChild;
    var decorative = last && (last.classList.contains('tt-module-nav-icon') || last.classList.contains('header-icon'));
    if (last && last !== nav.firstElementChild) {
      last.replaceWith(wrap);
      if (!decorative) wrap.appendChild(last);
    } else {
      nav.appendChild(wrap);
    }
    wrap.insertBefore(button, wrap.firstChild);
    contacts.forEach(function (b) { wrap.insertBefore(b, button); });
    apply();
  }

  apply();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
