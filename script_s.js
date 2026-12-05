(function() {
    var systemConfig = {
        'windows': 'https://zilingwj.github.io/win/win.html',
        'mac': 'https://zilingwj.github.io/mac/mac.html',
        'web': 'https://zilingwj.github.io/linux/linux.html'
    };

    var systemColors = {
        'windows': ['#4da3e6', '#0078d4', '#00bcf2'],
        'mac': ['#b388ff', '#7e57c2', '#9575cd'],
        'web': ['#1ee7c2', '#00bfa5', '#64ffda']
    };

    function handleCardClick(e) {
        var card = e.currentTarget;
        var system = card.dataset.system;

        // 保存选择到缓存
        localStorage.setItem('selectedSystem', system);

        burstEffect(card, system);

        setTimeout(function() {
            var url = systemConfig[system];
            if (url) window.location.href = url;
        }, 600);
    }

    function burstEffect(el, system) {
        var rect = el.getBoundingClientRect();
        var cx = rect.left + rect.width / 2;
        var cy = rect.top + rect.height / 2;
        var colors = systemColors[system] || ['#ffffff'];

        for (var i = 0; i < 30; i++) {
            var p = document.createElement('div');
            p.className = 'firework-particle';
            var color = colors[Math.floor(Math.random() * colors.length)];
            p.style.background = color;
            p.style.boxShadow = '0 0 10px ' + color;
            p.style.left = cx + 'px';
            p.style.top = cy + 'px';

            var angle = (i / 30) * Math.PI * 2;
            var dist = 50 + Math.random() * 120;
            var tx = Math.cos(angle) * dist;
            var ty = Math.sin(angle) * dist;

            p.animate([
                { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 },
                { transform: 'translate(calc(-50% + ' + tx + 'px), calc(-50% + ' + ty + 'px)) scale(0.2)', opacity: 0 }
            ], { duration: 550 + Math.random() * 350, easing: 'cubic-bezier(0,0.9,0.3,1)' });

            document.body.appendChild(p);
            setTimeout(function() { p.remove(); }, 1100);
        }
    }

    function checkClearCache() {
        var params = new URLSearchParams(window.location.search);
        if (params.get('c') !== null) {
            localStorage.removeItem('selectedSystem');
            window.location.replace(window.location.pathname);
        }
    }

    function init() {
        checkClearCache();

        // 如果有已保存的系统，自动跳转
        var saved = localStorage.getItem('selectedSystem');
        if (saved && systemConfig[saved]) {
            window.location.href = systemConfig[saved];
            return;
        }

        document.querySelectorAll('.system-card').forEach(function(card) {
            card.addEventListener('click', handleCardClick);
        });
    }

    document.addEventListener('DOMContentLoaded', init);
})();
