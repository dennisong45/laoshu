/**
 * Coordinate Heatmap Bundle
 * Combines coordinate tracking and heatmap visualization into a single file
 * 
 * Usage: Just include this single script file in your HTML
 * <script src="heatmap-bundle.js"></script>
 */

/**
 * Coordinate Tracker
 * Tracks user mouse coordinates and stores them with frequency counts
 */
class CoordinateTracker {
    constructor(options = {}) {
        this.data = new Map();
        this.isTracking = false;
        this.throttleDelay = options.throttleDelay || 100; // ms
        this.lastTrackTime = 0;
        this.storageKey = options.storageKey || 'coordinateHeatmapData';
        
        // Load existing data from localStorage
        this.loadData();
        
        // Bind methods
        this.trackCoordinate = this.throttle(this.trackCoordinate.bind(this), this.throttleDelay);
    }

    /**
     * Start tracking coordinates
     */
    startTracking() {
        if (this.isTracking) return;
        
        this.isTracking = true;
        document.addEventListener('mousemove', this.trackCoordinate);
        console.log('Coordinate tracking started');
    }

    /**
     * Stop tracking coordinates
     */
    stopTracking() {
        if (!this.isTracking) return;
        
        this.isTracking = false;
        document.removeEventListener('mousemove', this.trackCoordinate);
        console.log('Coordinate tracking stopped');
    }

    /**
     * Track a coordinate and increment its count
     */
    trackCoordinate(event) {
        const viewportX = Math.round(event.clientX);
        const viewportY = Math.round(event.clientY);
        
        // Get scroll position
        const scrollX = window.pageXOffset || document.documentElement.scrollLeft;
        const scrollY = window.pageYOffset || document.documentElement.scrollTop;
        
        // Calculate absolute page coordinates
        const absoluteX = viewportX + scrollX;
        const absoluteY = viewportY + scrollY;
        
        // Store both viewport and absolute coordinates
        const viewportKey = `viewport:${viewportX},${viewportY}`;
        const absoluteKey = `absolute:${absoluteX},${absoluteY}`;
        
        // Increment count for both coordinate systems
        const viewportCount = this.data.get(viewportKey) || 0;
        const absoluteCount = this.data.get(absoluteKey) || 0;
        
        this.data.set(viewportKey, viewportCount + 1);
        this.data.set(absoluteKey, absoluteCount + 1);
        
        // Save to localStorage periodically
        this.saveData();
    }

    /**
     * Get all coordinate data
     */
    getData(coordinateType = 'both') {
        return Array.from(this.data.entries())
            .filter(([key]) => {
                if (coordinateType === 'viewport') return key.startsWith('viewport:');
                if (coordinateType === 'absolute') return key.startsWith('absolute:');
                return true; // 'both'
            })
            .map(([coordinate, count]) => {
                const [type, coords] = coordinate.split(':');
                const [x, y] = coords.split(',').map(Number);
                return { x, y, count, type: type };
            });
    }

    /**
     * Get data for a specific coordinate
     */
    getCoordinateData(x, y, coordinateType = 'absolute') {
        const key = `${coordinateType}:${x},${y}`;
        return this.data.get(key) || 0;
    }

    /**
     * Get viewport coordinates for current scroll position
     */
    getViewportCoordinates(absoluteX, absoluteY) {
        const scrollX = window.pageXOffset || document.documentElement.scrollLeft;
        const scrollY = window.pageYOffset || document.documentElement.scrollTop;
        
        return {
            x: absoluteX - scrollX,
            y: absoluteY - scrollY
        };
    }

    /**
     * Get absolute coordinates from viewport coordinates
     */
    getAbsoluteCoordinates(viewportX, viewportY) {
        const scrollX = window.pageXOffset || document.documentElement.scrollLeft;
        const scrollY = window.pageYOffset || document.documentElement.scrollTop;
        
        return {
            x: viewportX + scrollX,
            y: viewportY + scrollY
        };
    }

    /**
     * Clear all data
     */
    clearData() {
        this.data.clear();
        localStorage.removeItem(this.storageKey);
        console.log('Coordinate data cleared');
    }

    /**
     * Save data to localStorage
     */
    saveData() {
        try {
            const dataArray = Array.from(this.data.entries());
            localStorage.setItem(this.storageKey, JSON.stringify(dataArray));
        } catch (error) {
            console.error('Failed to save coordinate data:', error);
        }
    }

    /**
     * Load data from localStorage
     */
    loadData() {
        try {
            const savedData = localStorage.getItem(this.storageKey);
            if (savedData) {
                const dataArray = JSON.parse(savedData);
                this.data = new Map(dataArray);
                console.log(`Loaded ${this.data.size} coordinate records`);
            }
        } catch (error) {
            console.error('Failed to load coordinate data:', error);
        }
    }

    /**
     * Throttle function to limit tracking frequency
     */
    throttle(func, delay) {
        let timeoutId;
        let lastExecTime = 0;
        
        return function (...args) {
            const currentTime = Date.now();
            
            if (currentTime - lastExecTime > delay) {
                func.apply(this, args);
                lastExecTime = currentTime;
            } else {
                clearTimeout(timeoutId);
                timeoutId = setTimeout(() => {
                    func.apply(this, args);
                    lastExecTime = Date.now();
                }, delay - (currentTime - lastExecTime));
            }
        };
    }

    /**
     * Export data as JSON
     */
    exportData() {
        return JSON.stringify(this.getData(), null, 2);
    }

    /**
     * Import data from JSON
     */
    importData(jsonData) {
        try {
            const importedData = JSON.parse(jsonData);
            this.data.clear();
            
            importedData.forEach(item => {
                const key = `${item.x},${item.y}`;
                this.data.set(key, item.count);
            });
            
            this.saveData();
            console.log(`Imported ${importedData.length} coordinate records`);
        } catch (error) {
            console.error('Failed to import coordinate data:', error);
        }
    }
}

/**
 * Heatmap Visualizer
 * Overlays coordinate data as a heatmap on the page
 */
class HeatmapVisualizer {
    constructor(options = {}) {
        this.canvas = null;
        this.ctx = null;
        this.isVisible = false;
        this.opacity = options.opacity || 0.6;
        this.maxRadius = options.maxRadius || 50;
        this.minRadius = options.minRadius || 5;
        // Always use dynamic gradient colors
        this.storageKey = options.storageKey || 'coordinateHeatmapData';
        this.animationFrame = null;
        this.coordinateType = options.coordinateType || 'absolute'; // 'absolute', 'viewport', or 'both'
        this.followScroll = options.followScroll !== false; // Default to true
        
        this.init();
    }

    /**
     * Initialize the heatmap overlay
     */
    init() {
        this.createCanvas();
        this.attachToDocument();
        this.setupResizeHandler();
    }

    /**
     * Create the canvas element for the heatmap
     */
    createCanvas() {
        this.canvas = document.createElement('canvas');
        this.canvas.id = 'heatmap-overlay';
        this.canvas.style.position = 'fixed';
        this.canvas.style.top = '0';
        this.canvas.style.left = '0';
        this.canvas.style.pointerEvents = 'none';
        this.canvas.style.zIndex = '9999';
        this.canvas.style.opacity = this.opacity;
        this.canvas.style.display = 'none';
        
        this.ctx = this.canvas.getContext('2d');
        this.resizeCanvas();
    }

    /**
     * Attach canvas to document
     */
    attachToDocument() {
        document.body.appendChild(this.canvas);
    }

    /**
     * Resize canvas to match viewport
     */
    resizeCanvas() {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
    }

    /**
     * Setup window resize and scroll handlers
     */
    setupResizeHandler() {
        window.addEventListener('resize', () => {
            this.resizeCanvas();
            if (this.isVisible) {
                this.render();
            }
        });

        // Handle scroll events to update heatmap position
        if (this.followScroll) {
            window.addEventListener('scroll', () => {
                if (this.isVisible) {
                    this.render();
                }
            });
        }
    }

    /**
     * Show the heatmap
     */
    show() {
        this.isVisible = true;
        this.canvas.style.display = 'block';
        this.render();
    }

    /**
     * Hide the heatmap
     */
    hide() {
        this.isVisible = false;
        this.canvas.style.display = 'none';
    }

    /**
     * Toggle heatmap visibility
     */
    toggle() {
        if (this.isVisible) {
            this.hide();
        } else {
            this.show();
        }
    }

    /**
     * Render the heatmap
     */
    render() {
        if (!this.isVisible) return;

        // Clear canvas
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

        // Get coordinate data
        const data = this.getCoordinateData();
        if (data.length === 0) return;

        // Find max count for normalization
        const maxCount = Math.max(...data.map(item => item.count));

        // Get current scroll position
        const scrollX = window.pageXOffset || document.documentElement.scrollLeft;
        const scrollY = window.pageYOffset || document.documentElement.scrollTop;

        // Render each coordinate
        data.forEach(item => {
            this.renderCoordinate(item, maxCount, scrollX, scrollY);
        });
    }

    /**
     * Render a single coordinate
     */
    renderCoordinate(item, maxCount, scrollX, scrollY) {
        const { x, y, count, type } = item;
        
        // Calculate viewport coordinates based on coordinate type
        let viewportX, viewportY;
        
        if (type === 'viewport') {
            // Viewport coordinates are already relative to viewport
            viewportX = x;
            viewportY = y;
        } else if (type === 'absolute') {
            // Convert absolute coordinates to viewport coordinates
            viewportX = x - scrollX;
            viewportY = y - scrollY;
        } else {
            // Default to absolute coordinates
            viewportX = x - scrollX;
            viewportY = y - scrollY;
        }
        
        // Skip coordinates that are outside the current viewport
        if (viewportX < -this.maxRadius || viewportX > this.canvas.width + this.maxRadius ||
            viewportY < -this.maxRadius || viewportY > this.canvas.height + this.maxRadius) {
            return;
        }
        
        // Calculate radius based on count
        const normalizedCount = count / maxCount;
        const radius = this.minRadius + (this.maxRadius - this.minRadius) * normalizedCount;
        
        // Calculate color based on count using dynamic gradient
        const color = this.getGradientColor(normalizedCount);
        
        // Create gradient
        const gradient = this.ctx.createRadialGradient(viewportX, viewportY, 0, viewportX, viewportY, radius);
        gradient.addColorStop(0, color);
        gradient.addColorStop(1, 'transparent');
        
        // Draw the heat point
        this.ctx.fillStyle = gradient;
        this.ctx.beginPath();
        this.ctx.arc(viewportX, viewportY, radius, 0, Math.PI * 2);
        this.ctx.fill();
    }

    /**
     * Get coordinate data from localStorage
     */
    getCoordinateData() {
        try {
            const savedData = localStorage.getItem(this.storageKey);
            if (savedData) {
                const dataArray = JSON.parse(savedData);
                return dataArray
                    .filter(([key]) => {
                        if (this.coordinateType === 'viewport') return key.startsWith('viewport:');
                        if (this.coordinateType === 'absolute') return key.startsWith('absolute:');
                        return true; // 'both'
                    })
                    .map(([coordinate, count]) => {
                        const [type, coords] = coordinate.split(':');
                        const [x, y] = coords.split(',').map(Number);
                        return { x, y, count, type: type };
                    });
            }
        } catch (error) {
            console.error('Failed to load coordinate data for visualization:', error);
        }
        return [];
    }

    /**
     * Update heatmap with new data
     */
    update() {
        if (this.isVisible) {
            this.render();
        }
    }

    /**
     * Set opacity
     */
    setOpacity(opacity) {
        this.opacity = Math.max(0, Math.min(1, opacity));
        this.canvas.style.opacity = this.opacity;
    }

    /**
     * Generate gradient color based on normalized value (0-1)
     * Based on heatmap.js color scheme: Blue → Cyan → Green → Yellow → Red
     */
    getGradientColor(value) {
        // Clamp between 0–1
        value = Math.max(0, Math.min(1, value));
      
        // Heatmap.js gradient map (blue → cyan → lime → yellow → red)
        const gradient = {
          0.0: [0, 0, 255],     // blue
          0.25: [0, 255, 255],  // cyan
          0.5: [0, 255, 0],     // lime
          0.75: [255, 255, 0],  // yellow
          1.0: [255, 0, 0]      // red
        };
      
        const keys = Object.keys(gradient).map(parseFloat).sort((a, b) => a - b);
      
        let lower = keys[0], upper = keys[keys.length - 1];
        for (let i = 0; i < keys.length - 1; i++) {
          if (value >= keys[i] && value <= keys[i + 1]) {
            lower = keys[i];
            upper = keys[i + 1];
            break;
          }
        }
      
        const t = (value - lower) / (upper - lower);
        const lc = gradient[lower];
        const uc = gradient[upper];
      
        const r = Math.round(lc[0] + (uc[0] - lc[0]) * t);
        const g = Math.round(lc[1] + (uc[1] - lc[1]) * t);
        const b = Math.round(lc[2] + (uc[2] - lc[2]) * t);
      
        // Heatmap.js also scales alpha with value (soft edges → hot cores)
        const alpha = value; // 0 = transparent, 1 = fully opaque
      
        return `rgba(${r}, ${g}, ${b}, ${alpha})`;
      }
      


    /**
     * Set radius range
     */
    setRadiusRange(minRadius, maxRadius) {
        this.minRadius = minRadius;
        this.maxRadius = maxRadius;
        if (this.isVisible) {
            this.render();
        }
    }

    /**
     * Set coordinate type for rendering
     */
    setCoordinateType(type) {
        this.coordinateType = type;
        if (this.isVisible) {
            this.render();
        }
    }

    /**
     * Enable or disable scroll following
     */
    setFollowScroll(follow) {
        this.followScroll = follow;
        
        // Remove existing scroll listener
        window.removeEventListener('scroll', this.render);
        
        // Add scroll listener if enabled
        if (follow) {
            window.addEventListener('scroll', () => {
                if (this.isVisible) {
                    this.render();
                }
            });
        }
    }

    /**
     * Clear the heatmap
     */
    clear() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }

    /**
     * Export heatmap as image
     */
    exportAsImage() {
        const link = document.createElement('a');
        link.download = 'heatmap.png';
        link.href = this.canvas.toDataURL();
        link.click();
    }

    /**
     * Get statistics about the heatmap data
     */
    getStats() {
        const data = this.getCoordinateData();
        if (data.length === 0) {
            return {
                totalPoints: 0,
                totalClicks: 0,
                maxCount: 0,
                avgCount: 0
            };
        }

        const totalClicks = data.reduce((sum, item) => sum + item.count, 0);
        const maxCount = Math.max(...data.map(item => item.count));
        const avgCount = totalClicks / data.length;

        return {
            totalPoints: data.length,
            totalClicks: totalClicks,
            maxCount: maxCount,
            avgCount: avgCount
        };
    }
}

// Auto-initialize when script loads
if (typeof window !== 'undefined') {
    // Expose classes globally
    window.CoordinateTracker = CoordinateTracker;
    window.HeatmapVisualizer = HeatmapVisualizer;
    
    // Create global instances
    window.coordinateTracker = new CoordinateTracker();
    window.heatmapVisualizer = new HeatmapVisualizer();
    
    // Create convenient window methods for easy access
    window.toggleHeatmap = () => {
        if (window.heatmapVisualizer.isVisible) {
            // Hide heatmap and start tracking
            window.heatmapVisualizer.hide();
            window.coordinateTracker.startTracking();
        } else {
            // Show heatmap and stop tracking
            window.coordinateTracker.stopTracking();
            window.heatmapVisualizer.show();
        }
    };
    
    window.showHeatmap = () => {
        // Stop tracking and show heatmap
        window.coordinateTracker.stopTracking();
        window.heatmapVisualizer.show();
    };
    
    window.hideHeatmap = () => {
        // Hide heatmap and start tracking
        window.heatmapVisualizer.hide();
        window.coordinateTracker.startTracking();
    };
    
    window.startTracking = () => {
        window.coordinateTracker.startTracking();
    };
    
    window.stopTracking = () => {
        window.coordinateTracker.stopTracking();
    };
    
    window.clearHeatmapData = () => {
        window.coordinateTracker.clearData();
        window.heatmapVisualizer.clear();
    };
    
    window.getHeatmapStats = () => {
        return window.heatmapVisualizer.getStats();
    };
    
    window.exportHeatmapData = () => {
        return window.coordinateTracker.exportData();
    };
    
    window.exportHeatmapImage = () => {
        window.heatmapVisualizer.exportAsImage();
    };
    
    // Don't auto-start tracking - user must call startTracking() manually
    
    // Add keyboard shortcut to toggle heatmap (Ctrl/Cmd + H)
    document.addEventListener('keydown', (event) => {
        if ((event.ctrlKey || event.metaKey) && event.key === 'h') {
            event.preventDefault();
            window.toggleHeatmap();
        }
    });
    
    console.log('🎯 Coordinate Heatmap Bundle loaded successfully!');
    console.log('Call window.startTracking() to begin collecting coordinates');
    console.log('Press Ctrl/Cmd + H to toggle heatmap overlay');
    console.log('Available window methods: startTracking(), showHeatmap(), hideHeatmap(), toggleHeatmap()');
}
