# Lofoten terrain provenance

Produced from a real Copernicus digital surface model (DSM), not a procedural approximation. The original 1×1 degree COG tile N68 E014 was downloaded from AWS (regional public S3 endpoint).

**Credit required by adapted-product license:** produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.

**Notice:** The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30.

* Dataset and license: https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM
* License text: https://docs.sentinel-hub.com/api/latest/static/files/data/dem/resources/license/License-COPDEM-30.pdf
* Download: https://s3.eu-central-1.amazonaws.com/copernicus-dem-30m/Copernicus_DSM_COG_10_N68_00_E014_00_DEM/Copernicus_DSM_COG_10_N68_00_E014_00_DEM.tif
* AWS docs: https://copernicus-dem-90m.s3.amazonaws.com/readme.html

Source SHA256 9e2808d08a744d532ae84b0131fd80f5fadffba999222172084311e738f9f9e8. GDAL 3.10.3 bilinear resampling onto EPSG:32633 (UTM 33N), signed 16-bit metre quantization, row-major, north-up. GeoTIFF source metadata gives WGS84 and 2x1 arc-second spacing; native ground spacing ~23m east-west and 31m north-south here. 30m local and 60m horizon products; 6565 wide edge cells outside the source tile have nodata -32768. All 919254 near cells valid.

The sea bitset uses nearest source DSM pixel <=0.1m; this is a practical approximate sea mask from flattened DEM elevations, **not** an independent mapped coastline or Copernicus Water Body Mask layer. Positive-elevation lakes aren't included. This terrain is a DSM, not exact bare earth; it may contain existing vegetation/buildings. No real bathymetry is provided. Airport runway surface adjustments, if necessary, are game adaptations, not aviation-survey data. Flyhy is entertainment, not for navigation. No product endorsement implied.

Metadata, raw grids and build_dem.py preserve reproducibility. Only lofoten-data.js and this attribution need be packaged with the browser simulator.

V10 directional horizon maps: `bake-horizons.py` uses the existing wide DEM (664×750, 60 m) resampled to 256×288 across the same UTM grid, calculating maximum upward slope along eight cardinal/diagonal directions up to 64 cells. Quantized sine-horizon angles are stored in two gzip-compressed RGBA arrays `lofoten-horizons.js`. This is a finite-radius terrain occlusion approximation, not a global light bake. No elevations modified.
