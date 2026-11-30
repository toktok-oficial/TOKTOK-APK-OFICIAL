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
  let template = null;
  let selectedUser = null;
  let searchVersion = 0;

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
  function renderUserCard(card) {
    const node = element('article', undefined, 'stamp-card reward-card');
    setCardBackground(node, card.color, card.imagen_url);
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
    node.append(top, stamps, label, progress);
    return node;
  }

  function renderCard(card, editable) {
    if (!editable) return renderUserCard(card);
    const node = element('article', undefined, 'stamp-card');
    setCardBackground(node, card.color, card.imagen_url);
    node.append(element('h3', card.titulo));
    const person = card.nombre || 'Usuario';
    node.append(element('p', `${editable ? 'Cliente' : 'Socio'}: ${person}${editable && card.telefono ? ` · ${card.telefono}` : ''}`));
    node.append(element('p', `${card.llenos} de ${card.total} sellos${card.llenos === card.total ? ' · Completada' : ''}`));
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
      const deleteCard = element('button', 'Eliminar tarjeta', 'delete-card-btn');
      remove.type = add.type = deleteCard.type = 'button';
      remove.disabled = card.llenos === 0;
      add.disabled = card.llenos === card.total;
      for (const [button, change] of [[remove, -1], [add, 1]]) {
        button.addEventListener('click', async () => {
          remove.disabled = add.disabled = deleteCard.disabled = true;
          try {
            await rpc('socios_cambiar_relleno', { p_tarjeta: card.id, p_cambio: change });
          } catch (error) {
            showError(error);
            remove.disabled = card.llenos === 0;
            add.disabled = card.llenos === card.total;
            deleteCard.disabled = false;
            return;
          }
          try {
            await loadCards();
            clearStatus();
          } catch (error) {
            console.error(error);
            showStatus('El sello se actualizó, pero no se pudo refrescar la lista. Recarga la página.', true);
          }
        });
      }
      deleteCard.addEventListener('click', async () => {
        if (!window.confirm(`¿Eliminar la tarjeta "${card.titulo}" de ${person}? Se perderán sus sellos; su cuenta no se eliminará.`)) return;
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
      actions.append(remove, add, deleteCard);
      node.append(actions);
    }
    return node;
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
    for (let i = 0; i < 6; i++) stamps.append(element('span', i < 2 ? '✓' : '', `stamp${i < 2 ? ' filled' : ''}`));
    card.append(stamps);
    preview.replaceChildren(card);
  }

  async function loadCards(hydrateDesign = false) {
    const cards = await rpc(page === 'socio' ? 'socios_tarjetas_creadas' : 'socios_mis_tarjetas');
    if (page === 'socio') {
      template = cards.find(isOwnTemplate) || null;
      if (hydrateDesign && template) {
        document.getElementById('title').value = template.titulo.slice(templatePrefix().length);
        document.getElementById('color').value = template.color;
        document.getElementById('image').value = template.imagen_url || '';
      }
      renderPreview();
    }
    const visibleCards = cards.filter(card => !isOwnTemplate(card));
    const container = document.getElementById('cards');
    container.replaceChildren();
    if (page === 'usuario') {
      document.getElementById('cards-count').textContent = `${visibleCards.length} ${visibleCards.length === 1 ? 'tarjeta' : 'tarjetas'}`;
    }
    if (!visibleCards.length) {
      if (page === 'socio') {
        container.append(element('p', 'Aún no has asignado tarjetas a tus clientes.', 'empty-cards'));
      } else {
        const empty = element('div', undefined, 'reward-empty');
        const icon = element('span', undefined, 'reward-empty-icon');
        icon.setAttribute('aria-hidden', 'true');
        icon.append(element('i', undefined, 'fas fa-stamp'));
        empty.append(icon, element('h3', 'Aún no tienes tarjetas'), element('p', 'Cuando un socio te asigne una tarjeta, aparecerá aquí.'));
        container.append(empty);
      }
    }
    for (const card of visibleCards) container.append(renderCard(card, page === 'socio'));
  }

  function setupSearch() {
    const phone = document.getElementById('phone');
    const search = document.getElementById('search');
    const selected = document.getElementById('selected-user');
    phone.addEventListener('input', () => {
      searchVersion++;
      selectedUser = null;
      selected.textContent = 'Busca un usuario por su número.';
    });
    search.addEventListener('click', async () => {
      const number = phone.value.trim();
      selectedUser = null;
      if (!number) {
        selected.textContent = 'Introduce un número.';
        return;
      }
      const version = ++searchVersion;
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
    const designForm = document.getElementById('card-form');
    const assignForm = document.getElementById('assign-form');
    const title = document.getElementById('title');
    const color = document.getElementById('color');
    const image = document.getElementById('image');
    const phone = document.getElementById('phone');
    const search = document.getElementById('search');
    title.maxLength = 80 - templatePrefix().length;
    [title, color, image].forEach(input => input.addEventListener('input', renderPreview));

    designForm.addEventListener('submit', async event => {
      event.preventDefault();
      const name = title.value.trim();
      if (!name) {
        showStatus('Introduce el nombre de tu tarjeta.', true);
        return;
      }
      const imageUrl = image.value.trim();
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
      try {
        await rpc('socios_crear_tarjeta', {
          p_usuario: currentUser.id, p_titulo: templatePrefix() + name,
          p_color: color.value, p_imagen_url: imageUrl || null, p_total: 1
        });
      } catch (error) {
        showError(error);
        button.disabled = false;
        return;
      }
      try {
        await loadCards(true);
        showStatus('Diseño guardado. Ya puedes asignarlo a tus clientes.');
        button.disabled = false;
      } catch (error) {
        console.error(error);
        showStatus('El diseño se guardó, pero no se pudo actualizar el panel. Recarga la página.', true);
      }
    });

    assignForm.addEventListener('submit', async event => {
      event.preventDefault();
      if (!template) {
        showStatus('Guarda primero el diseño de tu tarjeta.', true);
        return;
      }
      if (!selectedUser) {
        showStatus('Busca y selecciona un cliente antes de asignar la tarjeta.', true);
        return;
      }
      const total = Number(document.getElementById('total').value);
      if (!Number.isInteger(total) || total < 1 || total > 100) {
        showStatus('Elige entre 1 y 100 círculos.', true);
        return;
      }
      const button = assignForm.querySelector('button[type="submit"]');
      button.disabled = phone.disabled = search.disabled = true;
      try {
        await rpc('socios_crear_tarjeta', {
          p_usuario: selectedUser.id, p_titulo: template.titulo.slice(templatePrefix().length),
          p_color: template.color, p_imagen_url: template.imagen_url, p_total: total
        });
      } catch (error) {
        showError(error);
        button.disabled = phone.disabled = search.disabled = false;
        return;
      }
      selectedUser = null;
      phone.value = '';
      document.getElementById('selected-user').textContent = 'Busca un usuario por su número.';
      try {
        await loadCards();
        showStatus('Tarjeta asignada al cliente correctamente.');
        button.disabled = false;
      } catch (error) {
        console.error(error);
        showStatus('La tarjeta se asignó, pero no se pudo actualizar la lista. Recarga la página.', true);
      } finally {
        phone.disabled = search.disabled = false;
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
