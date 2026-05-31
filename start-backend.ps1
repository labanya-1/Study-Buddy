# Starts the FastAPI backend on http://localhost:5055
# Run from the project root:  .\start-backend.ps1
python -m uvicorn backend.main:app --reload --port 5055
