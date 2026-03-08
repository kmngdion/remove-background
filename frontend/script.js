const dropzone = document.getElementById('dropzone');
const fileInput = document.getElementById('fileInput');
const previewSection = document.getElementById('previewSection');
const fileGrid = document.getElementById('fileGrid');
const fileCount = document.getElementById('fileCount');
const processBtn = document.getElementById('processBtn');
const clearBtn = document.getElementById('clearBtn');
const loadingOverlay = document.getElementById('loadingOverlay');

let selectedFiles = [];
const MAX_FILES = 10;

// Drag and Drop Events
['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
    dropzone.addEventListener(eventName, preventDefaults, false);
});

function preventDefaults(e) {
    e.preventDefault();
    e.stopPropagation();
}

['dragenter', 'dragover'].forEach(eventName => {
    dropzone.addEventListener(eventName, () => dropzone.classList.add('dragover'), false);
});

['dragleave', 'drop'].forEach(eventName => {
    dropzone.addEventListener(eventName, () => dropzone.classList.remove('dragover'), false);
});

dropzone.addEventListener('drop', handleDrop, false);
dropzone.addEventListener('click', () => fileInput.click());

fileInput.addEventListener('change', function() {
    handleFiles(this.files);
    this.value = ''; // Reset input to allow selecting same files again
});

function handleDrop(e) {
    const dt = e.dataTransfer;
    const files = dt.files;
    handleFiles(files);
}

function handleFiles(files) {
    const newFiles = Array.from(files);
    
    // Filter out non image/video files
    const validFiles = newFiles.filter(file => file.type.startsWith('image/') || file.type.startsWith('video/'));
    
    if (validFiles.length < newFiles.length) {
        alert('Beberapa file diabaikan. Hanya format gambar dan video yang didukung.');
    }

    if (selectedFiles.length + validFiles.length > MAX_FILES) {
        alert(`Maksimal ${MAX_FILES} file. Anda hanya dapat menambahkan ${MAX_FILES - selectedFiles.length} file lagi.`);
        const allowedToAdd = validFiles.slice(0, Math.max(0, MAX_FILES - selectedFiles.length));
        selectedFiles = [...selectedFiles, ...allowedToAdd];
    } else {
        selectedFiles = [...selectedFiles, ...validFiles];
    }

    updateUI();
}

function updateUI() {
    if (selectedFiles.length > 0) {
        previewSection.style.display = 'block';
        clearBtn.style.display = 'inline-flex';
        processBtn.style.display = 'inline-flex';
    } else {
        previewSection.style.display = 'none';
    }

    fileCount.textContent = selectedFiles.length;
    renderFileGrid();
}

function renderFileGrid() {
    fileGrid.innerHTML = '';
    
    selectedFiles.forEach((file, index) => {
        const url = URL.createObjectURL(file);
        const card = document.createElement('div');
        card.className = 'file-card';
        card.dataset.index = index;

        let previewHTML = '';
        if (file.type.startsWith('image/')) {
            previewHTML = `<img src="${url}" alt="${file.name}">`;
        } else if (file.type.startsWith('video/')) {
            previewHTML = `<video src="${url}" muted loop onmouseenter="this.play()" onmouseleave="this.pause()"></video>`;
        }

        card.innerHTML = `
            <div class="file-preview">
                ${previewHTML}
                <button class="remove-btn" onclick="removeFile(${index})" title="Hapus file">×</button>
            </div>
            <div class="file-info">
                <div class="file-name" title="${file.name}">${file.name}</div>
                <div class="file-status" id="status-${index}">Siap diproses</div>
            </div>
        `;
        
        fileGrid.appendChild(card);
    });
}

window.removeFile = function(index) {
    selectedFiles.splice(index, 1);
    updateUI();
};

clearBtn.addEventListener('click', () => {
    selectedFiles = [];
    updateUI();
    document.querySelectorAll('.download-link').forEach(el => el.remove());
});

processBtn.addEventListener('click', async () => {
    if (selectedFiles.length === 0) return;

    const format = document.querySelector('input[name="format"]:checked').value;
    
    const formData = new FormData();
    selectedFiles.forEach(file => {
        formData.append('files', file);
    });
    formData.append('format', format);

    loadingOverlay.style.display = 'flex';
    processBtn.disabled = true;
    
    // Update status UI
    selectedFiles.forEach((_, i) => {
        const st = document.getElementById(`status-${i}`);
        if(st) st.textContent = 'Sedang diproses AI...';
    });

    try {
        const response = await fetch('/api/process', {
            method: 'POST',
            body: formData
        });

        const data = await response.json();

        if (response.ok) {
            // Processing success
            data.results.forEach((res, index) => {
                const card = document.querySelector(`.file-card[data-index="${index}"]`);
                const infoContainer = card.querySelector('.file-info');
                const statusEl = document.getElementById(`status-${index}`);
                
                // Hide remove button as the file is processed
                const removeBtn = card.querySelector('.remove-btn');
                if(removeBtn) removeBtn.style.display = 'none';

                if (res.error) {
                    statusEl.textContent = 'Gagal';
                    infoContainer.innerHTML += `<div class="error-text">${res.error}</div>`;
                } else {
                    statusEl.textContent = 'Selesai ✨';
                    statusEl.style.color = 'var(--success)';
                    
                    // Add download button
                    infoContainer.innerHTML += `<a href="${res.result_url}" class="download-link" download target="_blank">⬇️ Download Hasil</a>`;
                    
                    // Update preview with result
                    const preview = card.querySelector('.file-preview');
                    if (res.type === 'image') {
                        preview.innerHTML = `<img src="${res.result_url}" alt="Result">`;
                    } else {
                        preview.innerHTML = `<video src="${res.result_url}" controls muted loop onmouseenter="this.play()" onmouseleave="this.pause()"></video>`;
                    }
                }
            });
            
            // Clear current selection internally so processor doesn't submit twice but keep UI till clearBtn is clicked
            selectedFiles = [];
            processBtn.style.display = 'none';
        } else {
            alert(data.message || 'Terjadi kesalahan saat memproses file.');
        }

    } catch (error) {
        console.error('Error:', error);
        alert('Gagal terhubung ke server. Pastikan server sudah berjalan.');
    } finally {
        loadingOverlay.style.display = 'none';
        processBtn.disabled = false;
    }
});
