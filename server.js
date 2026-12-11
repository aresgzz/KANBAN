//  Hago servidor con Node.js + Express + MongoDB

require('dotenv').config({ quiet: true });
let express = require('express');
let session = require('express-session');
let mongodb = require('mongodb');
let MongoClient = mongodb.MongoClient;
let ObjectId = mongodb.ObjectId;
let dns = require('dns');

// Metí esto porque me daba error al probar en algunas redes
dns.setServers(['8.8.8.8', '8.8.4.4']);

let cadenaConexion = process.env.MONGO_URI;
if (cadenaConexion === undefined) {
  console.log('Falta MONGO_URI en el archivo .env');
  process.exit(1);
}

let app = express();
app.use(express.json());

// Meto esto por si la peticion no trae body así pongo un objeto vacio para que no falle
app.use(function (req, res, next) {
  if (req.body === undefined) {
    req.body = {};
  }
  next();
});

app.use(express.static('public'));

// Guardo en el server qn ha hecho login
app.use(session({
  secret: 'clave-secreta-kanban',
  resave: false,
  saveUninitialized: false
}));

let cliente = new MongoClient(cadenaConexion);
let usuarios;
let proyectos;
let tarjetas;


//  Funcion para  calcular los diferentes permisos que tiene un usuario
//  VER: puede ver la tarjeta
//  TACHAR: puede tachar las subtareas
//  MOVER: puede mover, editar, compartir y borrar la tarjeta

function calcularPermisos(tarjeta, proyecto, usuario) {
  let permisos = { ver: false, tachar: false, mover: false };

  // Admin puede hacer de todo
  if (usuario.rol === 'admin') {
    permisos.ver = true;
    permisos.tachar = true;
    permisos.mover = true;
  }

  // El dueño de la tarjeta puede hacer de todo
  if (tarjeta.dueno === usuario.usuario) {
    permisos.ver = true;
    permisos.tachar = true;
    permisos.mover = true;
  }

  // Un colab puede ver y tachar, pero no mover
  for (let i = 0; i < tarjeta.colaboradores.length; i++) {
    if (tarjeta.colaboradores[i] === usuario.usuario) {
      permisos.ver = true;
      permisos.tachar = true;
    }
  }

  // El dueño (del proyeto) puede ver todas las tarjetas de su proyecto
  if (proyecto !== null && proyecto.dueno === usuario.usuario) {
    permisos.ver = true;
  }

  return permisos;
}


//  REGISTRO, LOGIN, LOGOUT

app.post('/api/registro', function (req, res) {
  let nombre = req.body.nombre;
  let usuario = req.body.usuario;
  let password = req.body.password;

  if (typeof nombre !== 'string' || typeof usuario !== 'string' || typeof password !== 'string') {
    res.status(400).json({ error: 'Faltan datos' });
    return;
  }

  nombre = nombre.trim();
  usuario = usuario.trim().toLowerCase();

  if (nombre === '' || usuario === '' || password === '') {
    res.status(400).json({ error: 'Rellena todos los campos' });
    return;
  }

  usuarios.findOne({ usuario: usuario }).then(function (existe) {
    if (existe !== null) {
      res.status(400).json({ error: 'Ese usuario ya existe' });
      return;
    }

    let nuevo = {
      nombre: nombre,
      usuario: usuario,
      password: password,
      rol: 'usuario'
    };

    return usuarios.insertOne(nuevo).then(function () {
      req.session.usuario = { usuario: usuario, nombre: nombre, rol: 'usuario' };
      res.json({ usuario: usuario, nombre: nombre, rol: 'usuario' });
    });
  }).catch(function () {
    res.status(500).json({ error: 'Error del servidor' });
  });
});

app.post('/api/login', function (req, res) {
  let usuario = req.body.usuario;
  let password = req.body.password;

  if (typeof usuario !== 'string' || typeof password !== 'string') {
    res.status(400).json({ error: 'Faltan datos' });
    return;
  }

  usuario = usuario.trim().toLowerCase();

  usuarios.findOne({ usuario: usuario }).then(function (encontrado) {
    if (encontrado === null) {
      res.status(401).json({ error: 'Usuario o contraseña incorrectos' });
      return;
    }
    if (encontrado.password !== password) {
      res.status(401).json({ error: 'Usuario o contraseña incorrectos' });
      return;
    }

    req.session.usuario = {
      usuario: encontrado.usuario,
      nombre: encontrado.nombre,
      rol: encontrado.rol
    };
    res.json(req.session.usuario);
  }).catch(function () {
    res.status(500).json({ error: 'Error del servidor' });
  });
});

app.post('/api/logout', function (req, res) {
  req.session.destroy(function () {
    res.json({ ok: true });
  });
});

// Navegador pregunta quien soy cuando abro la página
app.get('/api/yo', function (req, res) {
  if (!req.session.usuario) {
    res.status(401).json({ error: 'No has iniciado sesion' });
    return;
  }
  res.json(req.session.usuario);
});


//  PROYECTOS

app.get('/api/proyectos', function (req, res) {
  if (!req.session.usuario) {
    res.status(401).json({ error: 'No has iniciado sesion' });
    return;
  }
  let yo = req.session.usuario;

  proyectos.find({}).toArray().then(function (todosLosProyectos) {
    return tarjetas.find({ colaboradores: yo.usuario }).toArray().then(function (tarjetasCompartidas) {

      // Hago lista cn proyectos donde me han compartido algo
      let idsDeProyectosCompartidos = [];
      for (let i = 0; i < tarjetasCompartidas.length; i++) {
        idsDeProyectosCompartidos.push(tarjetasCompartidas[i].proyectoId);
      }

      let propios = [];
      let compartidos = [];

      for (let i = 0; i < todosLosProyectos.length; i++) {
        let p = todosLosProyectos[i];
        let proyecto = { id: p._id.toString(), nombre: p.nombre, dueno: p.dueno };

        if (p.dueno === yo.usuario) {
          propios.push(proyecto);
        } else {
          if (yo.rol === 'admin') {
            compartidos.push(proyecto);
          } else {
            if (idsDeProyectosCompartidos.indexOf(proyecto.id) !== -1) {
              compartidos.push(proyecto);
            }
          }
        }
      }

      res.json({ propios: propios, compartidos: compartidos });
    });
  }).catch(function () {
    res.status(500).json({ error: 'Error del servidor' });
  });
});

app.post('/api/proyectos', function (req, res) {
  if (!req.session.usuario) {
    res.status(401).json({ error: 'No has iniciado sesion' });
    return;
  }
  let nombre = req.body.nombre;
  if (typeof nombre !== 'string' || nombre.trim() === '') {
    res.status(400).json({ error: 'El proyecto necesita un nombre' });
    return;
  }

  let nuevo = { nombre: nombre.trim(), dueno: req.session.usuario.usuario };
  proyectos.insertOne(nuevo).then(function (resultado) {
    res.json({ id: resultado.insertedId.toString() });
  }).catch(function () {
    res.status(500).json({ error: 'Error del servidor' });
  });
});

app.delete('/api/proyectos/:id', function (req, res) {
  if (!req.session.usuario) {
    res.status(401).json({ error: 'No has iniciado sesion' });
    return;
  }
  if (!ObjectId.isValid(req.params.id)) {
    res.status(400).json({ error: 'Id no valido' });
    return;
  }
  let yo = req.session.usuario;

  proyectos.findOne({ _id: new ObjectId(req.params.id) }).then(function (proyecto) {
    if (proyecto === null) {
      res.status(404).json({ error: 'Proyecto no encontrado' });
      return;
    }
    if (proyecto.dueno !== yo.usuario && yo.rol !== 'admin') {
      res.status(403).json({ error: 'Solo el dueño puede borrar el proyecto' });
      return;
    }
    // Primero borro tarjetas del proyecto y despues el proyecto
    return tarjetas.deleteMany({ proyectoId: proyecto._id.toString() }).then(function () {
      return proyectos.deleteOne({ _id: proyecto._id });
    }).then(function () {
      res.json({ ok: true });
    });
  }).catch(function () {
    res.status(500).json({ error: 'Error del servidor' });
  });
});

// Devuelve tarjetas de un proyecto q este usuario puede ver
app.get('/api/proyectos/:id/tarjetas', function (req, res) {
  if (!req.session.usuario) {
    res.status(401).json({ error: 'No has iniciado sesion' });
    return;
  }
  if (!ObjectId.isValid(req.params.id)) {
    res.status(400).json({ error: 'Id no valido' });
    return;
  }
  let yo = req.session.usuario;

  proyectos.findOne({ _id: new ObjectId(req.params.id) }).then(function (proyecto) {
    if (proyecto === null) {
      res.status(404).json({ error: 'Proyecto no encontrado' });
      return;
    }

    return tarjetas.find({ proyectoId: proyecto._id.toString() }).toArray().then(function (todas) {
      let lista = [];

      for (let i = 0; i < todas.length; i++) {
        let t = todas[i];
        let permisos = calcularPermisos(t, proyecto, yo);

        if (permisos.ver === true) {
          lista.push({
            id: t._id.toString(),
            titulo: t.titulo,
            descripcion: t.descripcion,
            columna: t.columna,
            dueno: t.dueno,
            colaboradores: t.colaboradores,
            lineas: t.lineas,
            puedeMover: permisos.mover,
            puedeTachar: permisos.tachar
          });
        }
      }

      // No tengo acceso porque no veo ninguna tarjeta y el proyecto no es mío
      if (lista.length === 0 && proyecto.dueno !== yo.usuario && yo.rol !== 'admin') {
        res.status(403).json({ error: 'No tienes acceso a este proyecto' });
        return;
      }

      res.json(lista);
    });
  }).catch(function () {
    res.status(500).json({ error: 'Error del servidor' });
  });
});


//  TARJETAS


// Creo tarjetita nueva (empiezo siempre en "ideas")
app.post('/api/tarjetas', function (req, res) {
  if (!req.session.usuario) {
    res.status(401).json({ error: 'No has iniciado sesion' });
    return;
  }
  let yo = req.session.usuario;
  let proyectoId = req.body.proyectoId;
  let titulo = req.body.titulo;
  let descripcion = req.body.descripcion;
  let lineasRecibidas = req.body.lineas;

  if (typeof proyectoId !== 'string' || !ObjectId.isValid(proyectoId)) {
    res.status(400).json({ error: 'Proyecto no valido' });
    return;
  }
  if (typeof titulo !== 'string' || titulo.trim() === '') {
    res.status(400).json({ error: 'La tarjeta necesita un titulo' });
    return;
  }
  if (typeof descripcion !== 'string') {
    descripcion = '';
  }

  // Preparo subtareas
  let lineas = [];
  if (Array.isArray(lineasRecibidas)) {
    for (let i = 0; i < lineasRecibidas.length; i++) {
      if (typeof lineasRecibidas[i] === 'string' && lineasRecibidas[i].trim() !== '') {
        lineas.push({ texto: lineasRecibidas[i].trim(), hecha: false });
      }
    }
  }

  proyectos.findOne({ _id: new ObjectId(proyectoId) }).then(function (proyecto) {
    if (proyecto === null) {
      res.status(404).json({ error: 'Proyecto no encontrado' });
      return;
    }

    // Miro si el usuario tiene acceso al proyecto
    return tarjetas.find({ proyectoId: proyectoId, colaboradores: yo.usuario }).toArray().then(function (compartidas) {
      let tieneAcceso = false;
      if (proyecto.dueno === yo.usuario) {
        tieneAcceso = true;
      }
      if (compartidas.length > 0) {
        tieneAcceso = true;
      }
      if (yo.rol === 'admin') {
        tieneAcceso = true;
      }
      if (tieneAcceso === false) {
        res.status(403).json({ error: 'No tienes acceso a este proyecto' });
        return;
      }

      let nueva = {
        proyectoId: proyectoId,
        titulo: titulo.trim(),
        descripcion: descripcion.trim(),
        columna: 'ideas',
        dueno: yo.usuario,
        colaboradores: [],
        lineas: lineas
      };

      return tarjetas.insertOne(nueva).then(function (resultado) {
        res.json({ ok: true, id: resultado.insertedId.toString() });
      });
    });
  }).catch(function () {
    res.status(500).json({ error: 'Error del servidor' });
  });
});

// Mover una tarjeta de columna (dueño/admin)
app.put('/api/tarjetas/:id/mover', function (req, res) {
  if (!req.session.usuario) {
    res.status(401).json({ error: 'No has iniciado sesion' });
    return;
  }
  if (!ObjectId.isValid(req.params.id)) {
    res.status(400).json({ error: 'Id no valido' });
    return;
  }
  let yo = req.session.usuario;
  let columna = req.body.columna;

  if (columna !== 'ideas' && columna !== 'porhacer' && columna !== 'enproceso' && columna !== 'terminado') {
    res.status(400).json({ error: 'Columna no valida' });
    return;
  }

  tarjetas.findOne({ _id: new ObjectId(req.params.id) }).then(function (tarjeta) {
    if (tarjeta === null) {
      res.status(404).json({ error: 'Tarjeta no encontrada' });
      return;
    }
    return proyectos.findOne({ _id: new ObjectId(tarjeta.proyectoId) }).then(function (proyecto) {
      let permisos = calcularPermisos(tarjeta, proyecto, yo);

      if (permisos.ver === false) {
        res.status(403).json({ error: 'No tienes acceso a esta tarjeta' });
        return;
      }
      if (permisos.mover === false) {
        res.status(403).json({ error: 'Solo el dueño puede mover la tarjeta' });
        return;
      }

      return tarjetas.updateOne({ _id: tarjeta._id }, { $set: { columna: columna } }).then(function () {
        res.json({ ok: true });
      });
    });
  }).catch(function () {
    res.status(500).json({ error: 'Error del servidor' });
  });
});

// Cambiar titulo y descripción (dueño/admin)
app.put('/api/tarjetas/:id', function (req, res) {
  if (!req.session.usuario) {
    res.status(401).json({ error: 'No has iniciado sesion' });
    return;
  }
  if (!ObjectId.isValid(req.params.id)) {
    res.status(400).json({ error: 'Id no valido' });
    return;
  }
  let yo = req.session.usuario;
  let titulo = req.body.titulo;
  let descripcion = req.body.descripcion;

  if (typeof titulo !== 'string' || titulo.trim() === '') {
    res.status(400).json({ error: 'La tarjeta necesita un titulo' });
    return;
  }
  if (typeof descripcion !== 'string') {
    descripcion = '';
  }

  tarjetas.findOne({ _id: new ObjectId(req.params.id) }).then(function (tarjeta) {
    if (tarjeta === null) {
      res.status(404).json({ error: 'Tarjeta no encontrada' });
      return;
    }
    return proyectos.findOne({ _id: new ObjectId(tarjeta.proyectoId) }).then(function (proyecto) {
      let permisos = calcularPermisos(tarjeta, proyecto, yo);

      if (permisos.ver === false) {
        res.status(403).json({ error: 'No tienes acceso a esta tarjeta' });
        return;
      }
      if (permisos.mover === false) {
        res.status(403).json({ error: 'Solo el dueño puede editar la tarjeta' });
        return;
      }

      return tarjetas.updateOne({ _id: tarjeta._id }, {
        $set: { titulo: titulo.trim(), descripcion: descripcion.trim() }
      }).then(function () {
        res.json({ ok: true });
      });
    });
  }).catch(function () {
    res.status(500).json({ error: 'Error del servidor' });
  });
});

// Tachar o destachar una subtarea (dueño/admin/colaboradores)
app.put('/api/tarjetas/:id/lineas/:pos', function (req, res) {
  if (!req.session.usuario) {
    res.status(401).json({ error: 'No has iniciado sesion' });
    return;
  }
  if (!ObjectId.isValid(req.params.id)) {
    res.status(400).json({ error: 'Id no valido' });
    return;
  }
  let yo = req.session.usuario;
  let pos = Number(req.params.pos);
  let hecha = false;
  if (req.body.hecha === true) {
    hecha = true;
  }

  tarjetas.findOne({ _id: new ObjectId(req.params.id) }).then(function (tarjeta) {
    if (tarjeta === null) {
      res.status(404).json({ error: 'Tarjeta no encontrada' });
      return;
    }
    return proyectos.findOne({ _id: new ObjectId(tarjeta.proyectoId) }).then(function (proyecto) {
      let permisos = calcularPermisos(tarjeta, proyecto, yo);

      if (permisos.tachar === false) {
        res.status(403).json({ error: 'No puedes tachar objetivos de esta tarjeta' });
        return;
      }
      if (!Number.isInteger(pos) || pos < 0 || pos >= tarjeta.lineas.length) {
        res.status(400).json({ error: 'Subtarea no valida' });
        return;
      }

      let campo = 'lineas.' + pos + '.hecha';
      let cambio = {};
      cambio[campo] = hecha;

      return tarjetas.updateOne({ _id: tarjeta._id }, { $set: cambio }).then(function () {
        res.json({ ok: true });
      });
    });
  }).catch(function () {
    res.status(500).json({ error: 'Error del servidor' });
  });
});

// Añadir una subtarea nueva (dueño/admin)
app.post('/api/tarjetas/:id/lineas', function (req, res) {
  if (!req.session.usuario) {
    res.status(401).json({ error: 'No has iniciado sesion' });
    return;
  }
  if (!ObjectId.isValid(req.params.id)) {
    res.status(400).json({ error: 'Id no valido' });
    return;
  }
  let yo = req.session.usuario;
  let texto = req.body.texto;

  if (typeof texto !== 'string' || texto.trim() === '') {
    res.status(400).json({ error: 'La subtarea esta vacia' });
    return;
  }

  tarjetas.findOne({ _id: new ObjectId(req.params.id) }).then(function (tarjeta) {
    if (tarjeta === null) {
      res.status(404).json({ error: 'Tarjeta no encontrada' });
      return;
    }
    return proyectos.findOne({ _id: new ObjectId(tarjeta.proyectoId) }).then(function (proyecto) {
      let permisos = calcularPermisos(tarjeta, proyecto, yo);

      if (permisos.ver === false) {
        res.status(403).json({ error: 'No tienes acceso a esta tarjeta' });
        return;
      }
      if (permisos.mover === false) {
        res.status(403).json({ error: 'Solo el dueño puede añadir subtareas' });
        return;
      }

      let nuevaLinea = { texto: texto.trim(), hecha: false };
      return tarjetas.updateOne({ _id: tarjeta._id }, { $push: { lineas: nuevaLinea } }).then(function () {
        res.json({ ok: true });
      });
    });
  }).catch(function () {
    res.status(500).json({ error: 'Error del servidor' });
  });
});

// Borrar una subtarea (dueño/admin)
app.delete('/api/tarjetas/:id/lineas/:pos', function (req, res) {
  if (!req.session.usuario) {
    res.status(401).json({ error: 'No has iniciado sesion' });
    return;
  }
  if (!ObjectId.isValid(req.params.id)) {
    res.status(400).json({ error: 'Id no valido' });
    return;
  }
  let yo = req.session.usuario;
  let pos = Number(req.params.pos);

  tarjetas.findOne({ _id: new ObjectId(req.params.id) }).then(function (tarjeta) {
    if (tarjeta === null) {
      res.status(404).json({ error: 'Tarjeta no encontrada' });
      return;
    }
    return proyectos.findOne({ _id: new ObjectId(tarjeta.proyectoId) }).then(function (proyecto) {
      let permisos = calcularPermisos(tarjeta, proyecto, yo);

      if (permisos.ver === false) {
        res.status(403).json({ error: 'No tienes acceso a esta tarjeta' });
        return;
      }
      if (permisos.mover === false) {
        res.status(403).json({ error: 'Solo el dueño puede borrar subtareas' });
        return;
      }
      if (!Number.isInteger(pos) || pos < 0 || pos >= tarjeta.lineas.length) {
        res.status(400).json({ error: 'Subtarea no valida' });
        return;
      }

      // Copio las subtaras menos la que se quiere borrar
      let lineasNuevas = [];
      for (let i = 0; i < tarjeta.lineas.length; i++) {
        if (i !== pos) {
          lineasNuevas.push(tarjeta.lineas[i]);
        }
      }

      return tarjetas.updateOne({ _id: tarjeta._id }, { $set: { lineas: lineasNuevas } }).then(function () {
        res.json({ ok: true });
      });
    });
  }).catch(function () {
    res.status(500).json({ error: 'Error del servidor' });
  });
});

// Compartir la tarjeta con otro usuario (dueño/admin)
app.post('/api/tarjetas/:id/compartir', function (req, res) {
  if (!req.session.usuario) {
    res.status(401).json({ error: 'No has iniciado sesion' });
    return;
  }
  if (!ObjectId.isValid(req.params.id)) {
    res.status(400).json({ error: 'Id no valido' });
    return;
  }
  let yo = req.session.usuario;
  let otro = req.body.usuario;

  if (typeof otro !== 'string' || otro.trim() === '') {
    res.status(400).json({ error: 'Escribe un usuario' });
    return;
  }
  otro = otro.trim().toLowerCase();

  tarjetas.findOne({ _id: new ObjectId(req.params.id) }).then(function (tarjeta) {
    if (tarjeta === null) {
      res.status(404).json({ error: 'Tarjeta no encontrada' });
      return;
    }
    return proyectos.findOne({ _id: new ObjectId(tarjeta.proyectoId) }).then(function (proyecto) {
      let permisos = calcularPermisos(tarjeta, proyecto, yo);

      if (permisos.ver === false) {
        res.status(403).json({ error: 'No tienes acceso a esta tarjeta' });
        return;
      }
      if (permisos.mover === false) {
        res.status(403).json({ error: 'Solo el dueño puede compartir la tarjeta' });
        return;
      }

      return usuarios.findOne({ usuario: otro }).then(function (usuarioOtro) {
        if (usuarioOtro === null) {
          res.status(404).json({ error: 'Ese usuario no existe' });
          return;
        }
        if (usuarioOtro.usuario === tarjeta.dueno) {
          res.status(400).json({ error: 'Esa persona ya es la dueña de la tarjeta' });
          return;
        }
        return tarjetas.updateOne({ _id: tarjeta._id }, { $addToSet: { colaboradores: otro } }).then(function () {
          res.json({ ok: true });
        });
      });
    });
  }).catch(function () {
    res.status(500).json({ error: 'Error del servidor' });
  });
});

// Dejar de compartir con un usuario
app.delete('/api/tarjetas/:id/compartir/:usuario', function (req, res) {
  if (!req.session.usuario) {
    res.status(401).json({ error: 'No has iniciado sesion' });
    return;
  }
  if (!ObjectId.isValid(req.params.id)) {
    res.status(400).json({ error: 'Id no valido' });
    return;
  }
  let yo = req.session.usuario;
  let otro = String(req.params.usuario).trim().toLowerCase();

  tarjetas.findOne({ _id: new ObjectId(req.params.id) }).then(function (tarjeta) {
    if (tarjeta === null) {
      res.status(404).json({ error: 'Tarjeta no encontrada' });
      return;
    }
    return proyectos.findOne({ _id: new ObjectId(tarjeta.proyectoId) }).then(function (proyecto) {
      let permisos = calcularPermisos(tarjeta, proyecto, yo);

      if (permisos.ver === false) {
        res.status(403).json({ error: 'No tienes acceso a esta tarjeta' });
        return;
      }
      if (permisos.mover === false) {
        res.status(403).json({ error: 'Solo el dueño puede quitar colaboradores' });
        return;
      }

      return tarjetas.updateOne({ _id: tarjeta._id }, { $pull: { colaboradores: otro } }).then(function () {
        res.json({ ok: true });
      });
    });
  }).catch(function () {
    res.status(500).json({ error: 'Error del servidor' });
  });
});

// Borrar la tarjeta (dueño/admin)
app.delete('/api/tarjetas/:id', function (req, res) {
  if (!req.session.usuario) {
    res.status(401).json({ error: 'No has iniciado sesion' });
    return;
  }
  if (!ObjectId.isValid(req.params.id)) {
    res.status(400).json({ error: 'Id no valido' });
    return;
  }
  let yo = req.session.usuario;

  tarjetas.findOne({ _id: new ObjectId(req.params.id) }).then(function (tarjeta) {
    if (tarjeta === null) {
      res.status(404).json({ error: 'Tarjeta no encontrada' });
      return;
    }
    return proyectos.findOne({ _id: new ObjectId(tarjeta.proyectoId) }).then(function (proyecto) {
      let permisos = calcularPermisos(tarjeta, proyecto, yo);

      if (permisos.ver === false) {
        res.status(403).json({ error: 'No tienes acceso a esta tarjeta' });
        return;
      }
      if (permisos.mover === false) {
        res.status(403).json({ error: 'Solo el dueño puede borrar la tarjeta' });
        return;
      }

      return tarjetas.deleteOne({ _id: tarjeta._id }).then(function () {
        res.json({ ok: true });
      });
    });
  }).catch(function () {
    res.status(500).json({ error: 'Error del servidor' });
  });
});


//  ARRANQUE: primero me conecto a Atlas y luego abro el puerto

cliente.connect().then(function () {
  let bd = cliente.db('kanban');
  usuarios = bd.collection('usuarios');
  proyectos = bd.collection('proyectos');
  tarjetas = bd.collection('tarjetas');
  console.log('Conectado a MongoDB Atlas');

  // Busco si ya exite el admin
  return usuarios.findOne({ usuario: 'admin' });
}).then(function (admin) {
  if (admin === null) {
    return usuarios.insertOne({
      nombre: 'Administrador',
      usuario: 'admin',
      password: 'admin1234',
      rol: 'admin'
    }).then(function () {
      console.log('Administrador creado: admin / admin1234');
    });
  }
}).then(function () {
  let puerto = process.env.PORT || 3000;
  app.listen(puerto, function () {
    console.log('Servidor en http://localhost:' + puerto);
  });
}).catch(function (error) {
  console.log('No se pudo conectar a MongoDB:', error.message);
  process.exit(1);
});
