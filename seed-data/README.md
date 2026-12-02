# Seed Data Directory

This directory contains JSON files used to seed the flood management system database with initial data.

## Files

- `risk-zones.json` - Risk zone locations and details
- `water-levels.json` - Water level monitoring data
- `alerts.json` - Flood alerts and warnings
- `incidents.json` - Reported flood incidents
- `evacuation-centers.json` - Evacuation center information
- `rescue-teams.json` - Rescue team assignments
- `weather-data.json` - Weather monitoring data
- `community-feedback.json` - Community reports and feedback

## How to Use

1. Edit the JSON files to customize the data for your needs
2. Run the seeder: `node server/utils/seedDatabase.js`
3. The data will be loaded into your MySQL database

## Data Format

Each file contains an array of objects. Example:

```json
[
  {
    "zone": "Zone-A",
    "risk_level": "Critical",
    "population_at_risk": 10000,
    "description": "Description here",
    "latitude": -1.310,
    "longitude": 36.825
  }
]
```

## Important Notes

- ⚠️ **Do not store real/sensitive data in these files** - they are for development/testing only
- 🔄 Replace with real data from your actual flood monitoring systems in production
- 📝 Coordinates should be in decimal format (latitude, longitude)
- 🎨 Risk levels: Critical, High, Moderate, Low
- ✅ Status values: Active, Acknowledged, Resolved, Monitoring, Available
