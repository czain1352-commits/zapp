import walnutFrameImg from '../../../../assets/images/wooden_walnut_frame_1797672478156.jpg';
import mapleSurfaceImg from '../../../../assets/images/wooden_maple_surface_1797672478872.jpg';
import alpineLakeImg from '../../../../assets/images/nature_alpine_lake_1797527941693.jpg';
import forestWaterfallImg from '../../../../assets/images/nature_forest_waterfall_1797527942470.jpg';
import geometricMosaicImg from '../../../../assets/images/puzzle_geometric_mosaic_1797526808338.jpg';
import courtyardArchImg from '../../../../assets/images/puzzle_islamic_courtyard_1797526806914.jpg';
import spaceCosmosImg from '../../../../assets/images/puzzle_space_cosmos_1797526811034.jpg';
import vintageTrainImg from '../../../../assets/images/puzzle_vehicles_train_1797526806948.jpg';
import wildLeopardImg from '../../../../assets/images/puzzle_wildlife_leopard_1797526806126.jpg';

export const WOODEN_FRAME_TEXTURE = walnutFrameImg;
export const WOODEN_TILE_TEXTURE = mapleSurfaceImg;

export const WOODEN_PICTURE_ASSETS: Readonly<Record<string, string>> = {
  pic_alpine_lake: alpineLakeImg,
  pic_forest_waterfall: forestWaterfallImg,
  pic_geometric_mosaic: geometricMosaicImg,
  pic_courtyard_arch: courtyardArchImg,
  pic_space_cosmos: spaceCosmosImg,
  pic_vintage_train: vintageTrainImg,
  pic_wild_leopard: wildLeopardImg,
};

export function getWoodenPictureAsset(itemId: string): string | null {
  return WOODEN_PICTURE_ASSETS[itemId] || null;
}
