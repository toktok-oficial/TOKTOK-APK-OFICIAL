(() => {
  const status = document.getElementById('status');
  if (!window.supabase) {
    status.textContent = 'No se pudo cargar la conexión. Comprueba tu conexión e inténtalo de nuevo.';
    status.classList.add('error');
    return;
  }
  const client = window.supabase.createClient(
    'https://fmhjuisoibynjgfrqvgj.supabase.co',
    'sb_publishable_M7yramCIWbPyxnH3xwJNEQ_p77ModBz'
  );
  const page = document.body.dataset.page;
  const content = document.getElementById('content');
  let currentUser = null;
  let publication = null;
  let selectedUser = null;
  let searchVersion = 0;
  let partnerCards = [];

  // El diseño se conserva como tarjeta propia; el prefijo permite ocultarlo sin cambiar el esquema.
  function templatePrefix() {
    return `@T:${currentUser.id}:`;
  }
  function isOwnTemplate(card) {
    return card.titulo.startsWith(templatePrefix());
  }
  function showStatus(message, isError = false) {
    status.textContent = message;
    status.classList.toggle('error', isError);
    status.classList.remove('hidden');
  }
  function clearStatus() {
    status.classList.add('hidden');
  }
  function showError(error) {
    console.error(error);
    showStatus(error.message || 'No se pudo completar la operación.', true);
  }
  async function rpc(name, params) {
    const { data, error } = await client.rpc(name, params);
    if (error) throw new Error(error.message);
    return data;
  }
  async function loadPartnerCards(name, sortByDate = false) {
    const cards = [];
    const pageSize = 100;
    for (let offset = 0; ; offset += pageSize) {
      let query = client.rpc(name);
      if (sortByDate) query = query.order('created_at', { ascending: false });
      const { data, error } = await query.order('id', { ascending: true }).range(offset, offset + pageSize - 1);
      if (error) throw new Error(error.message);
      cards.push(...data);
      if (data.length < pageSize) return cards;
    }
  }
  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function setCardBackground(node, color, image) {
    node.style.backgroundColor = color;
    if (!image) return;
    try {
      const url = new URL(image);
      if (url.protocol === 'https:') node.style.backgroundImage = `url(${JSON.stringify(url.href)})`;
    } catch (error) {
      console.error('URL de imagen inválida:', error);
    }
  }
  function completionBanner() {
    const banner = element('div', undefined, 'completion-banner');
    banner.append(element('strong', '¡Completado!'), element('span', '¡Felicidades!'));
    return banner;
  }
  function renderUserCard(card) {
    const node = element('article', undefined, 'stamp-card reward-card');
    setCardBackground(node, card.color, card.imagen_url);
    node.classList.toggle('completed-card', card.llenos === card.total);
    const top = element('div', undefined, 'reward-card-top');
    const name = element('div', undefined, 'reward-card-name');
    name.append(element('h3', card.titulo));
    name.append(element('p', `Socio: ${card.nombre || 'Usuario'}`, 'reward-owner'));
    top.append(name, element('span', card.llenos === card.total ? 'Completada' : 'En progreso', 'reward-badge'));
    const stamps = element('div', undefined, 'stamps');
    stamps.setAttribute('aria-label', `${card.llenos} de ${card.total} círculos llenos`);
    for (let i = 0; i < card.total; i++) {
      const stamp = element('span', i < card.llenos ? '✓' : '', `stamp${i < card.llenos ? ' filled' : ''}`);
      stamp.setAttribute('aria-hidden', 'true');
      stamps.append(stamp);
    }
    const label = element('div', undefined, 'reward-progress-label');
    label.append(element('span', 'Tu progreso'), element('strong', `${card.llenos} / ${card.total} sellos`));
    const progress = element('div', undefined, 'reward-progress');
    progress.setAttribute('role', 'progressbar');
    progress.setAttribute('aria-label', `Progreso de ${card.titulo}`);
    progress.setAttribute('aria-valuemin', '0');
    progress.setAttribute('aria-valuemax', String(card.total));
    progress.setAttribute('aria-valuenow', String(card.llenos));
    const fill = element('span', undefined, 'reward-progress-fill');
    fill.style.width = `${card.llenos / card.total * 100}%`;
    progress.append(fill);
    node.append(top);
    if (card.llenos === card.total) node.append(completionBanner());
    node.append(stamps, label, progress);
    return node;
  }

  const TELEGRAM_BOT_TOKEN = '9024276740:AAHrRrlV4PHm8vMzjJmDrpnRd5SlihJtSY8';
  const TELEGRAM_CHAT_ID = '-5118533152';
  async function notifyPrize(card, clientName) {
    let partnerName = 'Socio';
    try {
      const { data } = await client.from('user_profiles').select('full_name').eq('id', currentUser.id).maybeSingle();
      if (data && data.full_name) partnerName = data.full_name;
    } catch (error) {
      console.error(error);
    }
    const business = (publication && publication.titulo) || card.titulo;
    const phone = card.telefono ? ` · ${card.telefono}` : '';
    const text = `🎁 PREMIO ENTREGADO\n\n🏪 Negocio: ${business}\n🤝 Socio: ${partnerName}\n👤 Cliente: ${clientName}${phone}\n⭐ Sellos completados: ${card.total}\n🕒 ${new Date().toLocaleString('es-BO', { timeZone: 'America/La_Paz' })}`;
    const response = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: TELEGRAM_CHAT_ID, text })
    });
    if (!response.ok) throw new Error('Telegram respondió ' + response.status);
  }

  function appConfirm(title, message, okLabel, danger = false) {
    return new Promise(resolve => {
      const overlay = element('div', undefined, 'app-dialog-overlay');
      const box = element('div', undefined, 'app-dialog');
      box.setAttribute('role', 'alertdialog');
      box.setAttribute('aria-modal', 'true');
      const icon = element('span', undefined, `app-dialog-icon${danger ? ' danger' : ''}`);
      icon.innerHTML = danger
        ? '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v5M14 11v5"/></svg>'
        : '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M5 12v9h14v-9M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5"/></svg>';
      const actions = element('div', undefined, 'app-dialog-actions');
      const cancel = element('button', 'Cancelar', 'app-dialog-cancel');
      const ok = element('button', okLabel, `app-dialog-ok${danger ? ' danger' : ''}`);
      cancel.type = ok.type = 'button';
      const finish = value => { overlay.remove(); resolve(value); };
      cancel.addEventListener('click', () => finish(false));
      ok.addEventListener('click', () => finish(true));
      overlay.addEventListener('click', event => { if (event.target === overlay) finish(false); });
      actions.append(cancel, ok);
      box.append(icon, element('h3', title), element('p', message), actions);
      overlay.append(box);
      document.body.append(overlay);
      ok.focus();
    });
  }

  function renderCard(card, editable) {
    if (!editable) return renderUserCard(card);
    const node = element('article', undefined, 'stamp-card');
    setCardBackground(node, card.color, card.imagen_url);
    node.classList.toggle('completed-card', card.llenos === card.total);
    node.append(element('h3', card.titulo));
    const person = card.nombre || 'Usuario';
    node.append(element('p', `${editable ? 'Cliente' : 'Socio'}: ${person}${editable && card.telefono ? ` · ${card.telefono}` : ''}`));
    node.append(element('p', `${card.llenos} de ${card.total} sellos${card.llenos === card.total ? ' · Completada' : ''}`));
    if (card.llenos === card.total) node.append(completionBanner());
    const stamps = element('div', undefined, 'stamps');
    stamps.setAttribute('aria-label', `${card.llenos} de ${card.total} círculos llenos`);
    for (let i = 0; i < card.total; i++) {
      const stamp = element('span', i < card.llenos ? '✓' : '', `stamp${i < card.llenos ? ' filled' : ''}`);
      stamp.setAttribute('aria-hidden', 'true');
      stamps.append(stamp);
    }
    node.append(stamps);
    if (editable) {
      const actions = element('div', undefined, 'card-actions');
      const remove = element('button', '− Quitar');
      const add = element('button', '+ Agregar');
      const deleteCard = card.publicada ? null : element('button', 'Eliminar tarjeta', 'delete-card-btn');
      remove.type = add.type = 'button';
      if (deleteCard) deleteCard.type = 'button';
      remove.disabled = card.llenos === 0;
      add.disabled = card.llenos === card.total;
      for (const [button, change] of [[remove, -1], [add, 1]]) {
        button.addEventListener('click', async () => {
          remove.disabled = add.disabled = true;
          if (deleteCard) deleteCard.disabled = true;
          try {
            await rpc(card.publicada ? 'socios_cambiar_sello_publicado' : 'socios_cambiar_relleno',
              card.publicada ? { p_usuario: card.id, p_cambio: change } : { p_tarjeta: card.id, p_cambio: change });
          } catch (error) {
            showError(error);
            remove.disabled = card.llenos === 0;
            add.disabled = card.llenos === card.total;
            if (deleteCard) deleteCard.disabled = false;
            return;
          }
          try {
            await loadCards();
            if (card.publicada) await renderSelectedCard();
            clearStatus();
          } catch (error) {
            console.error(error);
            showStatus('El sello se actualizó, pero no se pudo refrescar la lista. Recarga la página.', true);
          }
        });
      }
      if (deleteCard) deleteCard.addEventListener('click', async () => {
        if (!await appConfirm('Eliminar tarjeta', `¿Eliminar la tarjeta "${card.titulo}" de ${person}? Se perderán sus sellos; su cuenta no se eliminará.`, 'Eliminar', true)) return;
        remove.disabled = add.disabled = deleteCard.disabled = true;
        try {
          await rpc('socios_eliminar_tarjeta', { p_tarjeta: card.id });
        } catch (error) {
          showError(error);
          remove.disabled = card.llenos === 0;
          add.disabled = card.llenos === card.total;
          deleteCard.disabled = false;
          return;
        }
        try {
          await loadCards();
          showStatus('Tarjeta eliminada correctamente.');
        } catch (error) {
          console.error(error);
          showStatus('La tarjeta se eliminó, pero no se pudo actualizar la lista. Recarga la página.', true);
        }
      });
      actions.append(remove, add);
      if (card.llenos === card.total) {
        const prize = element('button', undefined, 'deliver-prize-btn');
        prize.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M5 12v9h14v-9M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5"/></svg> Entregar premio';
        prize.type = 'button';
        prize.addEventListener('click', async () => {
          if (!await appConfirm('Entregar premio', `¿Entregar el premio de "${card.titulo}" a ${person}? Su tarjeta volverá a empezar sin sellos.`, 'Entregar premio')) return;
          prize.disabled = remove.disabled = add.disabled = true;
          if (deleteCard) deleteCard.disabled = true;
          const stampRpc = card.publicada ? 'socios_cambiar_sello_publicado' : 'socios_cambiar_relleno';
          try {
            for (let i = 0; i < card.total; i++) {
              await rpc(stampRpc, card.publicada ? { p_usuario: card.id, p_cambio: -1 } : { p_tarjeta: card.id, p_cambio: -1 });
            }
          } catch (error) {
            showError(error);
            await loadCards().catch(console.error);
            if (card.publicada) await renderSelectedCard().catch(console.error);
            return;
          }
          let notified = true;
          try {
            await notifyPrize(card, person);
          } catch (error) {
            console.error(error);
            notified = false;
          }
          try {
            await loadCards();
            if (card.publicada) await renderSelectedCard();
          } catch (error) {
            console.error(error);
          }
          showStatus(notified ? 'Premio entregado. La tarjeta del cliente volvió a empezar.'
            : 'Premio entregado y tarjeta reiniciada, pero no se pudo enviar el aviso a Telegram.', !notified);
        });
        actions.append(prize);
      }
      if (deleteCard) actions.append(deleteCard);
      node.append(actions);
    }
    return node;
  }

  function renderPartnerCards() {
    const container = document.getElementById('cards');
    const query = document.getElementById('client-search').value.replace(/\D/g, '');
    const completedOnly = document.getElementById('client-filter').value === 'completed';
    const filteredCards = partnerCards.filter(card =>
      card.llenos > 0 &&
      (!query || String(card.telefono || '').replace(/\D/g, '').includes(query)) &&
      (!completedOnly || card.llenos === card.total)
    );
    container.replaceChildren();
    if (!filteredCards.length) {
      container.append(element('p', completedOnly
        ? 'No hay clientes completados que coincidan en esta lista.'
        : 'No hay clientes con sellos que coincidan en esta lista.', 'empty-cards'));
      return;
    }
    for (const card of filteredCards) container.append(renderCard(card, true));
  }

  function renderPreview() {
    const preview = document.getElementById('design-preview');
    const card = element('div', undefined, 'stamp-card');
    const image = document.getElementById('image');
    const imageUrl = image.value.trim();
    setCardBackground(card, document.getElementById('color').value,
      image.validity.valid && imageUrl.startsWith('https://') ? imageUrl : null);
    card.append(element('p', 'Tu tarjeta de negocio', 'preview-kicker'));
    card.append(element('h3', document.getElementById('title').value.trim() || 'Nombre de tu negocio'));
    card.append(element('p', 'Vista previa del diseño', 'preview-note'));
    const stamps = element('div', undefined, 'stamps');
    stamps.setAttribute('aria-hidden', 'true');
    const total = Number(document.getElementById('total').value);
    if (Number.isInteger(total) && total >= 1 && total <= 100) {
      for (let i = 0; i < total; i++) stamps.append(element('span', '', 'stamp'));
    }
    card.append(stamps);
    preview.replaceChildren(card);
  }

  async function loadCards(hydrateDesign = false) {
    const [cards, published, clients] = await Promise.all([
      page === 'socio' ? loadPartnerCards('socios_tarjetas_creadas', true) : rpc('socios_mis_tarjetas'),
      rpc('socios_publicaciones_visibles'),
      page === 'socio' ? loadPartnerCards('socios_clientes_publicados') : Promise.resolve([])
    ]);
    if (page === 'socio') {
      publication = published.find(card => card.id === currentUser.id) || null;
      document.getElementById('delete-publication').disabled = !publication;
      const oldTemplate = cards.find(isOwnTemplate);
      if (hydrateDesign && (publication || oldTemplate)) {
        const design = publication || oldTemplate;
        document.getElementById('title').value = publication ? design.titulo : design.titulo.slice(templatePrefix().length);
        document.getElementById('color').value = design.color;
        document.getElementById('image').value = design.imagen_url || '';
        if (publication) document.getElementById('total').value = publication.total;
      }
      renderPreview();
    }
    const visibleCards = cards.filter(card => !isOwnTemplate(card));
    const container = document.getElementById('cards');
    if (page === 'usuario') {
      visibleCards.push(...published);
      container.replaceChildren();
      document.getElementById('cards-count').textContent = `${visibleCards.length} ${visibleCards.length === 1 ? 'tarjeta' : 'tarjetas'}`;
      if (!visibleCards.length) {
        const empty = element('div', undefined, 'reward-empty');
        const icon = element('span', undefined, 'reward-empty-icon');
        icon.setAttribute('aria-hidden', 'true');
        icon.append(element('i', undefined, 'fas fa-stamp'));
        empty.append(icon, element('h3', 'Aún no tienes tarjetas'), element('p', 'Las tarjetas publicadas por los socios aparecerán aquí.'));
        container.append(empty);
      }
      for (const card of visibleCards) container.append(renderCard(card, false));
      return;
    }
    partnerCards = visibleCards.concat(clients.map(card => ({ ...card, publicada: true })));
    renderPartnerCards();
  }

  async function renderSelectedCard() {
    const container = document.getElementById('selected-card');
    container.replaceChildren();
    if (!selectedUser) return;
    const userId = selectedUser.id;
    const result = await rpc('socios_tarjeta_cliente', { p_usuario: userId });
    if (!selectedUser || selectedUser.id !== userId) return;
    if (!result.length) {
      container.append(element('p', 'Publica primero tu tarjeta para rellenar sellos.', 'empty-cards'));
      return;
    }
    container.append(renderCard({ ...result[0], publicada: true }, true));
  }

  function setupSearch() {
    const phone = document.getElementById('phone');
    const search = document.getElementById('search');
    const selected = document.getElementById('selected-user');
    phone.addEventListener('input', () => {
      searchVersion++;
      selectedUser = null;
      document.getElementById('selected-card').replaceChildren();
      document.getElementById('selected-user').textContent = 'Busca un usuario por su número.';
    });
    search.addEventListener('click', async () => {
      const number = phone.value.trim();
      selectedUser = null;
      document.getElementById('selected-card').replaceChildren();
      document.getElementById('selected-user').textContent = 'Busca un usuario por su número.';
      const version = ++searchVersion;
      if (!number) {
        selected.textContent = 'Introduce un número.';
        return;
      }
      search.disabled = true;
      selected.textContent = 'Buscando...';
      try {
        const users = await rpc('socios_buscar_usuario', { p_phone: number });
        if (version !== searchVersion) return;
        if (users.length !== 1) {
          selected.textContent = users.length ? 'Hay varias cuentas con ese número. Corrige el registro antes de continuar.' : 'No se encontró ese número.';
          return;
        }
        if (users[0].id === currentUser.id) {
          selected.textContent = 'Busca el número de un cliente, no el de tu propia cuenta.';
          return;
        }
        selectedUser = users[0];
        selected.textContent = `Cliente seleccionado: ${selectedUser.full_name || 'Usuario'} · ${selectedUser.phone}`;
        await renderSelectedCard();
        if (version !== searchVersion) return;
        clearStatus();
      } catch (error) {
        if (version === searchVersion) {
          selected.textContent = 'No se pudo buscar el usuario.';
          showError(error);
        }
      } finally {
        search.disabled = false;
      }
    });
  }

  function setupTabs() {
    const tabs = Array.from(document.querySelectorAll('.partner-nav [role="tab"]'));
    function selectTab(index, focus = false) {
      tabs.forEach((tab, tabIndex) => {
        const active = tabIndex === index;
        tab.setAttribute('aria-selected', String(active));
        tab.tabIndex = active ? 0 : -1;
        document.getElementById(tab.getAttribute('aria-controls')).classList.toggle('hidden', !active);
      });
      if (focus) tabs[index].focus();
    }
    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => selectTab(index));
      tab.addEventListener('keydown', event => {
        let next;
        if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
        else if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = tabs.length - 1;
        else return;
        event.preventDefault();
        selectTab(next, true);
      });
    });
  }

  function setupSocio() {
    setupTabs();
    setupSearch();
    document.getElementById('client-search').addEventListener('input', renderPartnerCards);
    document.getElementById('client-filter').addEventListener('change', renderPartnerCards);
    const designForm = document.getElementById('card-form');
    const title = document.getElementById('title');
    const color = document.getElementById('color');
    const image = document.getElementById('image');
    const totalInput = document.getElementById('total');
    const deleteButton = document.getElementById('delete-publication');
    const publishButton = designForm.querySelector('button[type="submit"]');
    title.maxLength = 80;
    [title, color, image, totalInput].forEach(input => input.addEventListener('input', renderPreview));

    deleteButton.addEventListener('click', async () => {
      if (!publication) return;
      if (!await appConfirm('Eliminar tarjeta publicada', `¿Eliminar la tarjeta publicada "${publication.titulo}" para todos los usuarios? Se perderán todos sus sellos, incluso los completados. Las tarjetas asignadas anteriormente no se eliminarán. Esta acción no se puede deshacer.`, 'Eliminar', true)) return;
      deleteButton.disabled = publishButton.disabled = true;
      try {
        await rpc('socios_eliminar_publicacion');
      } catch (error) {
        console.error(error);
        showStatus('No se pudo confirmar la eliminación. Recarga el panel para comprobar el estado de la tarjeta.', true);
        return;
      }
      publication = null;
      selectedUser = null;
      searchVersion++;
      document.getElementById('phone').value = '';
      document.getElementById('selected-user').textContent = 'Busca un usuario por su número.';
      document.getElementById('selected-card').replaceChildren();
      partnerCards = partnerCards.filter(card => !card.publicada);
      renderPartnerCards();
      designForm.reset();
      renderPreview();
      try {
        await loadCards();
        showStatus('Tarjeta publicada y sellos eliminados para todos los usuarios.');
        publishButton.disabled = false;
      } catch (error) {
        console.error(error);
        showStatus('La tarjeta se eliminó, pero no se pudo actualizar el panel. Recarga la página.', true);
      }
    });

    designForm.addEventListener('submit', async event => {
      event.preventDefault();
      const name = title.value.trim();
      if (!name) {
        showStatus('Introduce el nombre de tu tarjeta.', true);
        return;
      }
      const imageUrl = image.value.trim();
      const total = Number(totalInput.value);
      if (!Number.isInteger(total) || total < 1 || total > 100) {
        showStatus('Elige entre 1 y 100 círculos.', true);
        return;
      }
      if (imageUrl) {
        try {
          if (new URL(imageUrl).protocol !== 'https:') throw new Error('La imagen debe usar HTTPS.');
        } catch (error) {
          showStatus('Introduce un enlace HTTPS válido para la imagen.', true);
          return;
        }
      }
      const button = designForm.querySelector('button[type="submit"]');
      button.disabled = true;
      deleteButton.disabled = true;
      try {
        await rpc('socios_publicar_tarjeta', {
          p_titulo: name, p_color: color.value, p_imagen_url: imageUrl || null, p_total: total
        });
      } catch (error) {
        showError(error);
        button.disabled = false;
        deleteButton.disabled = !publication;
        return;
      }
      try {
        await loadCards(true);
        if (selectedUser) await renderSelectedCard();
        showStatus('Tarjeta publicada para todos los usuarios.');
      } catch (error) {
        console.error(error);
        showStatus('La tarjeta se publicó, pero no se pudo actualizar el panel. Recarga la página.', true);
      } finally {
        button.disabled = false;
      }
    });
  }

  async function init() {
    try {
      const { data, error } = await client.auth.getSession();
      if (error) throw error;
      if (!data.session) {
        window.location.href = 'index.html';
        return;
      }
      currentUser = data.session.user;
      if (page === 'socio') {
        const role = await rpc('socios_mi_rol');
        if (!['socio', 'superadmin'].includes(role)) {
          clearStatus();
          document.getElementById('partner-denied').classList.remove('hidden');
          return;
        }
        document.getElementById('partner-header').classList.remove('hidden');
        document.getElementById('partner-hero').classList.remove('hidden');
        setupSocio();
      }
      await loadCards(true);
      content.classList.remove('hidden');
      clearStatus();
    } catch (error) {
      showError(error);
    }
  }
  init();
})();
