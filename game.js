window.addEventListener('DOMContentLoaded', () => {
    // --- Inicialización del Canvas y Contexto ---
    const canvas = document.getElementById("gameCanvas");
    const ctx = canvas.getContext("2d");
    const gameContainer = document.getElementById('game-container');
    const music = document.getElementById('background-music');

    // --- Función para ajustar el tamaño del canvas ---
    function resizeCanvas() {
        canvas.width = gameContainer.clientWidth;
        canvas.height = gameContainer.clientHeight;
    }
    window.addEventListener('resize', resizeCanvas);
    resizeCanvas();

    // --- Variables de Estado del Juego ---
    let score, mouseClickAttempts, specialMouseClicks;
    let specialMouseCooldown, lastShotTime, lastEnemySpawn;
    let gameState = 'loading'; // Estados: 'loading', 'startScreen', 'playing', 'gameOver'
    const mouse = { x: canvas.width / 2, y: canvas.height / 2 };
    
    // --- Constantes del Juego ---
    const MAX_PLAYER_HEALTH = 10;
    const PLAYER_FIRE_RATE = 300;
    const ASTEROID_BASE_HEALTH = 2;
    const BULLET_SPEED = 10;
    const BULLET_WIDTH = 15;
    const BULLET_HEIGHT = 30;
    const ENEMY_SPAWN_RATE = 700;
    const PLAYER_WIDTH = 70;
    const PLAYER_HEIGHT = 70;

    // --- Rutas de los Assets ---
    const imagePaths = {
        player: 'assets/nave.png',
        bullet: 'assets/glx.png',
        asteroid: 'assets/asteroide.png',
        asteroid2: 'assets/aster2.png',
        background: 'assets/fondo.jpg',
        explosion: 'assets/expl.png'
    };
    const images = {};

    // --- Arrays para los objetos del juego ---
    let player;
    let bullets = [];
    let enemies = [];
    let explosions = [];
    let gameLoopId;

    // --- CLASES DEL JUEGO ---
    class Player {
        constructor(x, y, width, height, img) {
            this.x = x; this.y = y; this.width = width; this.height = height; this.img = img; this.health = MAX_PLAYER_HEALTH;
        }
        draw() {
            if (this.img.complete && this.img.naturalWidth > 0) {
                ctx.drawImage(this.img, this.x - this.width / 2, this.y - this.height / 2, this.width, this.height);
            }
        }
        update() {
            this.x = mouse.x; this.y = mouse.y;
            if (this.x < this.width / 2) this.x = this.width / 2;
            if (this.x > canvas.width - this.width / 2) this.x = canvas.width - this.width / 2;
            if (this.y < this.height / 2) this.y = this.height / 2;
            if (this.y > canvas.height - this.height / 2) this.y = canvas.height - this.height / 2;
        }
        takeDamage(amount) {
            this.health -= amount;
            if (this.health <= 0) { this.health = 0; gameState = 'gameOver'; }
        }
    }

    class Bullet {
        constructor(x, y, width, height, speed, img) {
            this.x = x; this.y = y; this.width = width; this.height = height; this.speed = speed; this.img = img;
        }
        draw() {
            if (this.img.complete && this.img.naturalWidth > 0) {
                ctx.drawImage(this.img, this.x - this.width / 2, this.y, this.width, this.height);
            } else {
                ctx.fillStyle = 'cyan';
                ctx.fillRect(this.x - this.width / 2, this.y, this.width, this.height);
            }
        }
        update() { this.y -= this.speed; }
    }

    class Enemy {
        constructor(img, health) {
            this.width = 60; this.height = 60; this.x = Math.random() * canvas.width; this.y = -this.height; this.img = img; this.health = health; this.angle = 0; this.rotationSpeed = (Math.random() - 0.5) * 0.05;
        }
        draw() {
            ctx.save();
            ctx.translate(this.x, this.y);
            ctx.rotate(this.angle);
            if (this.img.complete && this.img.naturalWidth > 0) {
                ctx.drawImage(this.img, -this.width / 2, -this.height / 2, this.width, this.height);
            } else {
                ctx.fillStyle = 'red';
                ctx.fillRect(-this.width / 2, -this.height / 2, this.width, this.height);
            }
            ctx.restore();
        }
        takeDamage(amount) { this.health -= amount; return this.health <= 0; }
        update() { this.angle += this.rotationSpeed; }
    }

    class SkullSimple extends Enemy {
        constructor() { super(images.asteroid, ASTEROID_BASE_HEALTH); this.speed = Math.random() * 2 + 1; }
        update() { super.update(); this.y += this.speed; }
    }

    class SkullComplex extends Enemy {
        constructor() {
            super(images.asteroid2, ASTEROID_BASE_HEALTH + 1);
            const moveTypes = ['diagonal', 'sine', 'zigzag'];
            this.moveType = moveTypes[Math.floor(Math.random() * moveTypes.length)];
            this.speedY = Math.random() * 1.5 + 1; this.speedX = (Math.random() - 0.5) * 4;
            this.initialX = this.x; this.frequency = Math.random() * 0.02 + 0.01; this.amplitude = Math.random() * 80 + 40;
        }
        update() {
            super.update(); this.y += this.speedY;
            switch (this.moveType) {
                case 'diagonal': this.x += this.speedX; break;
                case 'sine': this.x = this.initialX + Math.sin(this.y * this.frequency) * this.amplitude; break;
                case 'zigzag': this.x += this.speedX; if (this.x <= 0 || this.x >= canvas.width) { this.speedX *= -1; } break;
            }
            if (this.x < -this.width || this.x > canvas.width + this.width) { this.y = canvas.height + 100; }
        }
    }

    class Explosion {
        constructor(x, y, img) {
            this.x = x; this.y = y; this.img = img; this.size = 80; this.life = 15;
        }
        draw() {
            if (this.img.complete && this.img.naturalWidth > 0) {
                ctx.drawImage(this.img, this.x - this.size / 2, this.y - this.size / 2, this.size, this.size);
            }
        }
        update() { this.life--; }
    }

    // --- LÓGICA DE RESETEO E INICIO ---
    function resetGame() {
        score = 0; mouseClickAttempts = 0; specialMouseClicks = 0; specialMouseCooldown = false;
        lastShotTime = 0; lastEnemySpawn = 0;
        player.health = MAX_PLAYER_HEALTH; player.x = canvas.width / 2; player.y = canvas.height - 100;
        bullets = []; enemies = []; explosions = [];
        music.currentTime = 0;
        music.play().catch(e => console.log("Reinicio: El navegador impidió la reproducción automática."));
        gameState = 'playing';
    }

    function initGame() {
        player = new Player(canvas.width / 2, canvas.height - 100, PLAYER_WIDTH, PLAYER_HEIGHT, images.player);
        gameState = 'startScreen';
        if (!gameLoopId) { gameLoop(); }
    }

    // --- LÓGICA DE ACTUALIZACIÓN ---
    function updateGameObjects() {
        player.update();
        bullets.forEach((b, i) => { b.update(); if (b.y < -b.height) bullets.splice(i, 1); });
        enemies.forEach((e, i) => { e.update(); if (e.y > canvas.height + e.height) enemies.splice(i, 1); });
        explosions.forEach((e, i) => { e.update(); if (e.life <= 0) explosions.splice(i, 1); });
    }

    function checkCollisions() {
        for (let i = bullets.length - 1; i >= 0; i--) {
            for (let j = enemies.length - 1; j >= 0; j--) {
                const b = bullets[i]; const e = enemies[j]; if (!b || !e) continue;
                if (Math.hypot(b.x - e.x, b.y - e.y) < e.width / 2) {
                    bullets.splice(i, 1);
                    if (e.takeDamage(1)) {
                        score++; explosions.push(new Explosion(e.x, e.y, images.explosion)); enemies.splice(j, 1);
                    }
                    break;
                }
            }
        }
        for (let i = enemies.length - 1; i >= 0; i--) {
            const e = enemies[i]; if (!e) continue;
            if (Math.hypot(player.x - e.x, player.y - e.y) < (player.width / 2) + (e.width / 2)) {
                player.takeDamage(1); explosions.push(new Explosion(e.x, e.y, images.explosion)); enemies.splice(i, 1);
            }
        }
    }
    
    // --- FUNCIONES DE DIBUJADO ---
    function drawUI() {
        ctx.fillStyle = "white"; ctx.font = "20px 'Segoe UI'"; ctx.textAlign = "left";
        ctx.fillText(`Puntuación: ${score}`, 20, 30); ctx.fillText(`Clics: ${mouseClickAttempts}`, 20, 55);
        ctx.textAlign = "right";
        if (specialMouseCooldown) { ctx.fillStyle = "red"; ctx.fillText("Ataque Especial: Enfriando...", canvas.width - 20, 30); } 
        else { ctx.fillStyle = "cyan"; ctx.fillText(`Ataque Especial: ${5 - specialMouseClicks} / 5`, canvas.width - 20, 30); }
        const healthBarWidth = 200, healthBarHeight = 20; const healthBarX = (canvas.width / 2) - (healthBarWidth / 2); const healthBarY = 20;
        ctx.strokeStyle = "white"; ctx.lineWidth = 2; ctx.strokeRect(healthBarX, healthBarY, healthBarWidth, healthBarHeight);
        const healthPercent = player.health / MAX_PLAYER_HEALTH;
        if (healthPercent < 0.3) { ctx.fillStyle = "hsl(0, 100%, 50%)"; } else if (healthPercent < 0.6) { ctx.fillStyle = "hsl(60, 100%, 40%)"; } else { ctx.fillStyle = "hsl(120, 100%, 40%)"; }
        ctx.fillRect(healthBarX, healthBarY, healthBarWidth * healthPercent, healthBarHeight);
        ctx.fillStyle = "white"; ctx.font = "16px 'Segoe UI'"; ctx.textAlign = "center";
        ctx.fillText(`${player.health} / ${MAX_PLAYER_HEALTH}`, canvas.width / 2, healthBarY + 15);
    }

    function drawCustomCursor() {
        ctx.strokeStyle = "rgba(255, 120, 0, 0.9)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(mouse.x, mouse.y, 15, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(mouse.x - 10, mouse.y); ctx.lineTo(mouse.x + 10, mouse.y); ctx.moveTo(mouse.x, mouse.y - 10); ctx.lineTo(mouse.x, mouse.y + 10); ctx.stroke();
    }
    
    // --- BUCLE DEL JUEGO (GAME LOOP) ---
    function gameLoop() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        
        // Dibuja el fondo si está listo, si no, un fondo negro.
        if (images.background.complete && images.background.naturalWidth > 0) {
            ctx.drawImage(images.background, 0, 0, canvas.width, canvas.height);
        } else {
            ctx.fillStyle = 'black'; ctx.fillRect(0, 0, canvas.width, canvas.height);
        }

        switch (gameState) {
            case 'startScreen':
                ctx.fillStyle = "rgba(0, 0, 0, 0.5)"; ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.fillStyle = "white"; ctx.font = "bold 50px 'Segoe UI'"; ctx.textAlign = "center";
                ctx.fillText("CAZADOR DE CALAVERAS", canvas.width / 2, canvas.height / 2 - 40);
                ctx.font = "30px 'Segoe UI'"; ctx.fillText("Haz clic para iniciar", canvas.width / 2, canvas.height / 2 + 20);
                drawCustomCursor();
                break;
            
            case 'playing':
                const now = Date.now(); 
                if (now - lastEnemySpawn > ENEMY_SPAWN_RATE) { lastEnemySpawn = now; enemies.push(Math.random() < 0.7 ? new SkullSimple() : new SkullComplex()); }
                updateGameObjects(); 
                checkCollisions();
                
                explosions.forEach(e => e.draw());
                enemies.forEach(e => e.draw());
                bullets.forEach(b => b.draw());
                player.draw(); 
                
                drawUI(); 
                drawCustomCursor();
                break;

            case 'gameOver':
                music.pause();
                // Dibuja el estado final del juego para que no desaparezca todo
                explosions.forEach(e => e.draw()); enemies.forEach(e => e.draw()); bullets.forEach(b => b.draw()); player.draw();
                drawUI();
                // Superpone la pantalla de Game Over
                ctx.fillStyle = "rgba(0, 0, 0, 0.7)"; ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.fillStyle = "red"; ctx.font = "bold 50px 'Segoe UI'"; ctx.textAlign = "center";
                ctx.fillText("¡JUEGO TERMINADO!", canvas.width / 2, canvas.height / 2 - 40);
                ctx.fillStyle = "white"; ctx.font = "30px 'Segoe UI'"; ctx.fillText(`Puntuación Final: ${score}`, canvas.width / 2, canvas.height / 2 + 20);
                ctx.font = "20px 'Segoe UI'"; ctx.fillText("Haz clic para reiniciar", canvas.width / 2, canvas.height / 2 + 70);
                drawCustomCursor();
                break;
        }
        
        gameLoopId = requestAnimationFrame(gameLoop);
    }

    // --- MANEJADORES DE EVENTOS ---
    function handleMouseClick() {
        if (gameState === 'startScreen') {
            gameState = 'playing';
            resetGame();
        } else if (gameState === 'playing') {
            mouseClickAttempts++; 
            const now = Date.now();
            if (now - lastShotTime > PLAYER_FIRE_RATE) {
                lastShotTime = now; bullets.push(new Bullet(player.x, player.y - PLAYER_HEIGHT / 2, BULLET_WIDTH, BULLET_HEIGHT, BULLET_SPEED, images.bullet));
            }
            if (!specialMouseCooldown) {
                for (let i = enemies.length - 1; i >= 0; i--) {
                    const e = enemies[i];
                    if (Math.hypot(mouse.x - e.x, mouse.y - e.y) < e.width / 2) {
                        score++; explosions.push(new Explosion(e.x, e.y, images.explosion)); enemies.splice(i, 1);
                        if (++specialMouseClicks >= 5) {
                            specialMouseCooldown = true; specialMouseClicks = 0; setTimeout(() => { specialMouseCooldown = false; }, 10000);
                        }
                        break;
                    }
                }
            }
        } else if (gameState === 'gameOver') {
            resetGame();
        }
    }
    canvas.addEventListener("mousemove", (event) => { const rect = canvas.getBoundingClientRect(); mouse.x = event.clientX - rect.left; mouse.y = event.clientY - rect.top; });
    canvas.addEventListener("click", handleMouseClick);
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());

    // --- SISTEMA DE CARGA DE ASSETS PROFESIONAL ---
    function loadAllImages() {
        let loadedCount = 0;
        const totalImages = Object.keys(imagePaths).length;
        const imagePromises = [];

        // Dibuja la pantalla de carga inicial
        ctx.fillStyle = 'black';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = 'white';
        ctx.font = '20px "Segoe UI"';
        ctx.textAlign = 'center';
        
        for (const key in imagePaths) {
            const promise = new Promise((resolve, reject) => {
                const img = new Image();
                img.src = imagePaths[key];
                images[key] = img;
                img.onload = () => {
                    loadedCount++;
                    // Actualiza la barra de carga
                    const progress = loadedCount / totalImages;
                    ctx.fillStyle = 'black';
                    ctx.fillRect(0, 0, canvas.width, canvas.height);
                    ctx.fillStyle = 'white';
                    ctx.fillText('Cargando Assets...', canvas.width / 2, canvas.height / 2 - 30);
                    ctx.fillStyle = 'gray';
                    ctx.fillRect(canvas.width / 2 - 150, canvas.height / 2, 300, 25);
                    ctx.fillStyle = 'orange';
                    ctx.fillRect(canvas.width / 2 - 150, canvas.height / 2, 300 * progress, 25);
                    resolve();
                };
                img.onerror = () => {
                    reject(`Error al cargar: ${imagePaths[key]}`);
                };
            });
            imagePromises.push(promise);
        }

        Promise.all(imagePromises)
            .then(() => {
                console.log("Todos los assets cargados correctamente.");
                initGame(); // Inicia el juego si todo está bien
            })
            .catch((error) => {
                // Muestra un error claro en el canvas si algo falla
                ctx.fillStyle = 'black';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.fillStyle = 'red';
                ctx.font = '18px "Segoe UI"';
                ctx.textAlign = 'center';
                ctx.fillText("¡Error Crítico!", canvas.width / 2, canvas.height / 2 - 20);
                ctx.fillText(error, canvas.width / 2, canvas.height / 2 + 20);
                console.error(error);
            });
    }

    loadAllImages(); // Inicia todo el proceso de carga
});

