import os
import shutil
import uuid
import subprocess
from fastapi import FastAPI, File, UploadFile, Form, BackgroundTasks
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from typing import List
from PIL import Image
from transparent_background import Remover

app = FastAPI()

# Allow CORS for local dev
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize Remover (loads the model into memory)
# We will use this for images
remover = Remover()

UPLOAD_DIR = os.path.join(os.path.dirname(__file__), "uploads")
PROCESSED_DIR = os.path.join(os.path.dirname(__file__), "processed")
FRONTEND_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "frontend")

os.makedirs(UPLOAD_DIR, exist_ok=True)
os.makedirs(PROCESSED_DIR, exist_ok=True)

# Mount frontend static files
if os.path.exists(FRONTEND_DIR):
    app.mount("/", StaticFiles(directory=FRONTEND_DIR, html=True), name="frontend")

def process_image(input_path: str, output_path: str, format_type: str):
    img = Image.open(input_path).convert('RGB')
    
    if format_type.lower() == 'jpeg' or format_type.lower() == 'jpg':
        out = remover.process(img, type='white') # White background for JPEG
        out = out.convert('RGB')
        out.save(output_path, format='JPEG', quality=95)
    else:
        out = remover.process(img, type='rgba') # Transparent background for PNG
        out.save(output_path, format='PNG')

def process_video(input_path: str, output_dir: str):
    # For video, it's safer to use the CLI as it handles frame extraction and audio
    cmd = [
        "transparent-background",
        "--source", input_path,
        "--dest", output_dir
    ]
    subprocess.run(cmd, check=True)

@app.post("/api/process")
async def process_files(files: List[UploadFile] = File(...), format: str = Form(...)):
    if len(files) > 10:
        return JSONResponse(status_code=400, content={"message": "Maksimal 10 file yang diizinkan."})

    results = []

    for file in files:
        ext = os.path.splitext(file.filename)[1].lower()
        file_id = str(uuid.uuid4())
        
        input_filename = f"{file_id}{ext}"
        input_path = os.path.join(UPLOAD_DIR, input_filename)
        
        with open(input_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
            
        is_video = ext in ['.mp4', '.mov', '.avi', '.webm']
        
        try:
            if is_video:
                # Video processing
                process_video(input_path, PROCESSED_DIR)
                # the tool usually appends _rgba for output
                output_filename = f"{file_id}_rgba.mp4"
                output_path = os.path.join(PROCESSED_DIR, output_filename)
                
                # Check if it exists, sometimes it creates .webm based on OS/codec
                if not os.path.exists(output_path):
                     output_filename = f"{file_id}_rgba.webm"
                     output_path = os.path.join(PROCESSED_DIR, output_filename)
                
                if os.path.exists(output_path):
                     results.append({
                         "original_name": file.filename,
                         "result_url": f"/api/download/{output_filename}",
                         "type": "video"
                     })
                else:
                     results.append({"original_name": file.filename, "error": "Gagal memproses video"})

            else:
                # Image processing
                out_ext = ".jpg" if format.lower() in ['jpeg', 'jpg'] else ".png"
                output_filename = f"{file_id}_processed{out_ext}"
                output_path = os.path.join(PROCESSED_DIR, output_filename)
                
                process_image(input_path, output_path, format)
                
                results.append({
                     "original_name": file.filename,
                     "result_url": f"/api/download/{output_filename}",
                     "type": "image"
                 })
        except Exception as e:
            results.append({"original_name": file.filename, "error": str(e)})

    return JSONResponse(content={"results": results})


@app.get("/api/download/{filename}")
async def download_file(filename: str):
    file_path = os.path.join(PROCESSED_DIR, filename)
    if os.path.exists(file_path):
        return FileResponse(path=file_path, filename=filename)
    return JSONResponse(status_code=404, content={"message": "File tidak ditemukan"})

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
