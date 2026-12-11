//  KANBAN 

//  Variabless
let yo = null;               // usuario que ha iniciado sesion
let proyectoActual = null;   // id del proyecto que se esta viendo
let proyectos = { propios: [], compartidos: [] };
let tarjetas = [];           // tarjetas del proyecto actual
let modoRegistro = false;    // false = login, true = registro

let columnas = ['ideas', 'porhacer', 'enproceso', 'terminado'];


//  EL LOGIN Y EL REGISTRO

function entrarEnLaApp() {
  document.getElementById('login').style.display = 'none';
  document.getElementById('app').style.display = 'block';

  let texto = yo.nombre;
  if (yo.rol === 'admin') {
    texto = texto + ' (admin)';
  }
  document.getElementById('textoUsuario').textContent = 'Usuario: ' + texto;

  cargarProyectos(null);
}

// El btn entrar hace login o registro si estamos en modo registro
document.getElementById('btnEntrar').addEventListener('click', function () {
  let datos = {
    usuario: document.getElementById('inputUsuario').value,
    password: document.getElementById('inputPassword').value
  };
  let url = '/api/login';

  if (modoRegistro === true) {
    url = '/api/registro';
    datos.nombre = document.getElementById('inputNombre').value;
  }

  fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(datos)
  }).then(function (respuesta) {
    return respuesta.json().then(function (json) {
      if (respuesta.ok === false) {
        document.getElementById('errorLogin').textContent = json.error;
        return;
      }
      yo = json;
      document.getElementById('errorLogin').textContent = '';
      document.getElementById('inputPassword').value = '';
      entrarEnLaApp();
    });
  });
});

// El btn registrarse cambia entre modo registro o login
document.getElementById('btnRegistro').addEventListener('click', function () {
  if (modoRegistro === false) {
    modoRegistro = true;
    document.getElementById('filaNombre').style.display = 'block';
    document.getElementById('btnEntrar').textContent = 'Crear cuenta';
    document.getElementById('btnRegistro').textContent = 'Volver al login';
  } else {
    modoRegistro = false;
    document.getElementById('filaNombre').style.display = 'none';
    document.getElementById('btnEntrar').textContent = 'Entrar';
    document.getElementById('btnRegistro').textContent = 'Registrarse';
  }
  document.getElementById('errorLogin').textContent = '';
});

document.getElementById('btnSalir').addEventListener('click', function () {
  fetch('/api/logout', { method: 'POST' }).then(function () {
    yo = null;
    proyectoActual = null;
    document.getElementById('app').style.display = 'none';
    document.getElementById('login').style.display = 'block';
  });
});


//  LOS PROYECTOSSSS

function cargarProyectos(proyectoQueQuieroVer) {
  fetch('/api/proyectos').then(function (respuesta) {
    return respuesta.json();
  }).then(function (json) {
    proyectos = json;
    rellenarSelectProyectos(proyectoQueQuieroVer);
  });
}

function rellenarSelectProyectos(proyectoQueQuieroVer) {
  let select = document.getElementById('selectProyecto');
  select.innerHTML = '';

  // El grupo con mis proyects
  let grupoPropios = document.createElement('optgroup');
  grupoPropios.label = 'Mis proyectos';
  for (let i = 0; i < proyectos.propios.length; i++) {
    let opcion = document.createElement('option');
    opcion.value = proyectos.propios[i].id;
    opcion.textContent = proyectos.propios[i].nombre;
    grupoPropios.appendChild(opcion);
  }
  if (proyectos.propios.length > 0) {
    select.appendChild(grupoPropios);
  }

  // El grupo con los proyexctos que me compartenm
  let grupoCompartidos = document.createElement('optgroup');
  grupoCompartidos.label = 'Compartidos conmigo';
  for (let i = 0; i < proyectos.compartidos.length; i++) {
    let opcion = document.createElement('option');
    opcion.value = proyectos.compartidos[i].id;
    opcion.textContent = proyectos.compartidos[i].nombre + ' (de ' + proyectos.compartidos[i].dueno + ')';
    grupoCompartidos.appendChild(opcion);
  }
  if (proyectos.compartidos.length > 0) {
    select.appendChild(grupoCompartidos);
  }

  // Muestro mensaje si no hay ningún proyecto
  if (proyectos.propios.length === 0 && proyectos.compartidos.length === 0) {
    proyectoActual = null;
    document.getElementById('mensajeVacio').style.display = 'block';
    document.getElementById('zonaTablero').style.display = 'none';
    document.getElementById('tituloProyecto').textContent = '';
    return;
  }

  // Escojo proyecto que quiero que se vea
  let elegido = proyectoQueQuieroVer;
  if (elegido === null) {
    elegido = proyectoActual;
  }
  if (buscarProyecto(elegido) === null) {
    elegido = select.options[0].value;
  }
  select.value = elegido;
  verProyecto(elegido);
}

function buscarProyecto(id) {
  for (let i = 0; i < proyectos.propios.length; i++) {
    if (proyectos.propios[i].id === id) {
      return proyectos.propios[i];
    }
  }
  for (let i = 0; i < proyectos.compartidos.length; i++) {
    if (proyectos.compartidos[i].id === id) {
      return proyectos.compartidos[i];
    }
  }
  return null;
}

function verProyecto(id) {
  proyectoActual = id;
  let proyecto = buscarProyecto(id);

  document.getElementById('mensajeVacio').style.display = 'none';
  document.getElementById('zonaTablero').style.display = 'block';

  // Aquí diferencio si el proyecto es mío o me lo han compartiudo
  if (proyecto.dueno === yo.usuario) {
    document.getElementById('tituloProyecto').textContent = proyecto.nombre + ' (proyecto propio)';
  } else {
    document.getElementById('tituloProyecto').textContent = proyecto.nombre + ' (compartido por ' + proyecto.dueno + ')';
  }

  // El btn de borrar el proyecto sólo lo puede ver el dueño del proyecto o el admin
  if (proyecto.dueno === yo.usuario || yo.rol === 'admin') {
    document.getElementById('btnBorrarProyecto').style.display = 'inline';
  } else {
    document.getElementById('btnBorrarProyecto').style.display = 'none';
  }

  cargarTarjetas();
}

document.getElementById('selectProyecto').addEventListener('change', function () {
  verProyecto(document.getElementById('selectProyecto').value);
});

document.getElementById('btnNuevoProyecto').addEventListener('click', function () {
  let nombre = prompt('Nombre del proyecto:');
  if (nombre === null || nombre.trim() === '') {
    return;
  }

  fetch('/api/proyectos', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nombre: nombre })
  }).then(function (respuesta) {
    return respuesta.json().then(function (json) {
      if (respuesta.ok === false) {
        alert(json.error);
        return;
      }
      cargarProyectos(json.id);
    });
  });
});

document.getElementById('btnBorrarProyecto').addEventListener('click', function () {
  if (confirm('¿Seguro que quieres borrar el proyecto y sus tarjetas?') === false) {
    return;
  }

  fetch('/api/proyectos/' + proyectoActual, { method: 'DELETE' }).then(function (respuesta) {
    return respuesta.json().then(function (json) {
      if (respuesta.ok === false) {
        alert(json.error);
        return;
      }
      proyectoActual = null;
      cargarProyectos(null);
    });
  });
});

//  TABLERITOOO

function cargarTarjetas() {
  fetch('/api/proyectos/' + proyectoActual + '/tarjetas').then(function (respuesta) {
    return respuesta.json().then(function (json) {
      if (respuesta.ok === false) {
        alert(json.error);
        return;
      }
      tarjetas = json;
      dibujarTablero();
    });
  });
}

function dibujarTablero() {
  // Vacío las cuatro columnas
  for (let i = 0; i < columnas.length; i++) {
    document.getElementById(columnas[i]).innerHTML = '';
  }

  // Dibujo cada tarjeta en su columna
  for (let i = 0; i < tarjetas.length; i++) {
    let tarjeta = tarjetas[i];
    let divTarjeta = crearTarjeta(tarjeta);
    document.getElementById(tarjeta.columna).appendChild(divTarjeta);
  }
}

function crearTarjeta(tarjeta) {
  let div = document.createElement('div');
  div.className = 'tarjeta';
  div.dataset.id = tarjeta.id;

  // Si no está permitido que la mueva la pongo en modo solo-lectura ya que SortableJS no las mueve de esta manera
  if (tarjeta.puedeMover === false) {
    div.className = 'tarjeta solo-lectura';
  }

  // Título
  let titulo = document.createElement('b');
  titulo.textContent = tarjeta.titulo;
  div.appendChild(titulo);

  // Descripción
  if (tarjeta.descripcion !== '') {
    let descripcion = document.createElement('div');
    descripcion.textContent = tarjeta.descripcion;
    div.appendChild(descripcion);
  }

  // Subtareas con su checkbox
  for (let i = 0; i < tarjeta.lineas.length; i++) {
    let linea = tarjeta.lineas[i];
    let fila = document.createElement('div');

    let checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = linea.hecha;
    if (tarjeta.puedeTachar === false) {
      checkbox.disabled = true;
    }

    let texto = document.createElement('span');
    texto.textContent = ' ' + linea.texto;
    if (linea.hecha === true) {
      texto.className = 'hecha';
    }

    // Aquí aviso al server después de marcar o desmarcar el checkbox
    checkbox.addEventListener('change', function () {
      tacharLinea(tarjeta.id, i, checkbox.checked);
    });

    fila.appendChild(checkbox);
    fila.appendChild(texto);

    // El dueño puede borrar tambn una subtarea
    if (tarjeta.puedeMover === true) {
      let botonQuitar = document.createElement('button');
      botonQuitar.textContent = 'x';
      botonQuitar.addEventListener('click', function () {
        borrarLinea(tarjeta.id, i);
      });
      fila.appendChild(botonQuitar);
    }

    div.appendChild(fila);
  }

  // Aquí confirmo quien es el dueño
  let info = document.createElement('div');
  info.style.fontSize = '12px';
  info.textContent = 'Dueño: ' + tarjeta.dueno;
  if (tarjeta.colaboradores.length > 0) {
    info.textContent = info.textContent + ' | Colaboradores: ' + tarjeta.colaboradores.join(', ');
  }
  div.appendChild(info);

  // Los botones solo los pueden ver quien mueve la tarjeta
  if (tarjeta.puedeMover === true) {
    let botonSubtarea = document.createElement('button');
    botonSubtarea.textContent = '+ Subtarea';
    botonSubtarea.addEventListener('click', function () {
      anadirLinea(tarjeta.id);
    });

    let botonEditar = document.createElement('button');
    botonEditar.textContent = 'Editar';
    botonEditar.addEventListener('click', function () {
      editarTarjeta(tarjeta);
    });

    let botonCompartir = document.createElement('button');
    botonCompartir.textContent = 'Compartir';
    botonCompartir.addEventListener('click', function () {
      compartirTarjeta(tarjeta.id);
    });

    let botonQuitarColab = document.createElement('button');
    botonQuitarColab.textContent = 'Quitar colab.';
    botonQuitarColab.addEventListener('click', function () {
      quitarColaborador(tarjeta.id);
    });

    let botonBorrar = document.createElement('button');
    botonBorrar.textContent = 'Borrar';
    botonBorrar.addEventListener('click', function () {
      borrarTarjeta(tarjeta.id);
    });

    div.appendChild(botonSubtarea);
    div.appendChild(botonEditar);
    div.appendChild(botonCompartir);
    div.appendChild(botonQuitarColab);
    div.appendChild(botonBorrar);
  }

  return div;
}


//  CREACIÓN DE TARJETAA

document.getElementById('btnCrearTarjeta').addEventListener('click', function () {
  let titulo = document.getElementById('tarjetaTitulo').value;
  let descripcion = document.getElementById('tarjetaDescripcion').value;
  let textoLineas = document.getElementById('tarjetaLineas').value;

  if (titulo.trim() === '') {
    alert('Escribe un titulo');
    return;
  }

  // Aquí hago que cada línea del textarea sea una subtarea
  let lineas = textoLineas.split('\n');

  fetch('/api/tarjetas', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      proyectoId: proyectoActual,
      titulo: titulo,
      descripcion: descripcion,
      lineas: lineas
    })
  }).then(function (respuesta) {
    return respuesta.json().then(function (json) {
      if (respuesta.ok === false) {
        alert(json.error);
        return;
      }
      document.getElementById('tarjetaTitulo').value = '';
      document.getElementById('tarjetaDescripcion').value = '';
      document.getElementById('tarjetaLineas').value = '';
      cargarTarjetas();
    });
  });
});


//  Aquí tengo las diferentes acciones sobre las tarjetas

function tacharLinea(idTarjeta, posicion, hecha) {
  fetch('/api/tarjetas/' + idTarjeta + '/lineas/' + posicion, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ hecha: hecha })
  }).then(function (respuesta) {
    return respuesta.json().then(function (json) {
      if (respuesta.ok === false) {
        alert(json.error);
      }
      cargarTarjetas();
    });
  });
}

function anadirLinea(idTarjeta) {
  let texto = prompt('Texto de la nueva subtarea:');
  if (texto === null || texto.trim() === '') {
    return;
  }

  fetch('/api/tarjetas/' + idTarjeta + '/lineas', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ texto: texto })
  }).then(function (respuesta) {
    return respuesta.json().then(function (json) {
      if (respuesta.ok === false) {
        alert(json.error);
      }
      cargarTarjetas();
    });
  });
}

function borrarLinea(idTarjeta, posicion) {
  fetch('/api/tarjetas/' + idTarjeta + '/lineas/' + posicion, {
    method: 'DELETE'
  }).then(function (respuesta) {
    return respuesta.json().then(function (json) {
      if (respuesta.ok === false) {
        alert(json.error);
      }
      cargarTarjetas();
    });
  });
}

function editarTarjeta(tarjeta) {
  let nuevoTitulo = prompt('Título:', tarjeta.titulo);
  if (nuevoTitulo === null) {
    return;
  }
  let nuevaDescripcion = prompt('Descripción:', tarjeta.descripcion);
  if (nuevaDescripcion === null) {
    return;
  }

  fetch('/api/tarjetas/' + tarjeta.id, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ titulo: nuevoTitulo, descripcion: nuevaDescripcion })
  }).then(function (respuesta) {
    return respuesta.json().then(function (json) {
      if (respuesta.ok === false) {
        alert(json.error);
      }
      cargarTarjetas();
    });
  });
}

function compartirTarjeta(idTarjeta) {
  let otro = prompt('Nombre de usuario con quien compartir:');
  if (otro === null || otro.trim() === '') {
    return;
  }

  fetch('/api/tarjetas/' + idTarjeta + '/compartir', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ usuario: otro })
  }).then(function (respuesta) {
    return respuesta.json().then(function (json) {
      if (respuesta.ok === false) {
        alert(json.error);
      }
      cargarTarjetas();
    });
  });
}

function quitarColaborador(idTarjeta) {
  let otro = prompt('Usuario al que quieres dejar de compartir la tarjeta:');
  if (otro === null || otro.trim() === '') {
    return;
  }

  fetch('/api/tarjetas/' + idTarjeta + '/compartir/' + encodeURIComponent(otro), {
    method: 'DELETE'
  }).then(function (respuesta) {
    return respuesta.json().then(function (json) {
      if (respuesta.ok === false) {
        alert(json.error);
      }
      cargarTarjetas();
    });
  });
}

function borrarTarjeta(idTarjeta) {
  if (confirm('¿Borrar esta tarjeta?') === false) {
    return;
  }

  fetch('/api/tarjetas/' + idTarjeta, { method: 'DELETE' }).then(function (respuesta) {
    return respuesta.json().then(function (json) {
      if (respuesta.ok === false) {
        alert(json.error);
      }
      cargarTarjetas();
    });
  });
}


//  DRAG AND DROP con SortableJS
//  El funcionamiento es sencillito: cada columna es una lista Sortable. Todas comparten el mismo "group", asi se pueden pasar tarjetas de una a otra.

function alSoltarTarjeta(evento) {
  let idTarjeta = evento.item.dataset.id;
  let columnaDestino = evento.to.dataset.columna;
  let columnaOrigen = evento.from.dataset.columna;

  // Si se suelta en la ,isma columna no guardo nada
  if (columnaDestino === columnaOrigen) {
    return;
  }

  fetch('/api/tarjetas/' + idTarjeta + '/mover', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ columna: columnaDestino })
  }).then(function (respuesta) {
    return respuesta.json().then(function (json) {
      if (respuesta.ok === false) {
        alert(json.error);
      }
      // Pido otra vez las tarjetas para que muestren lo que hay de verdad
      cargarTarjetas();
    });
  });
}

for (let i = 0; i < columnas.length; i++) {
  let lista = document.getElementById(columnas[i]);

  new Sortable(lista, {
    group: 'tarjetas',
    animation: 150,
    filter: '.solo-lectura',      // las tarjetas de solo lectura no se arrastran
    preventOnFilter: false,       // para que sus checkboxes sigan en funcionamiento
    onEnd: alSoltarTarjeta
  });
}


//  Aquí veo si al abrir la página ya había una sesión iniciada anteriormentre

fetch('/api/yo').then(function (respuesta) {
  if (respuesta.ok === true) {
    respuesta.json().then(function (json) {
      yo = json;
      entrarEnLaApp();
    });
  }
});
