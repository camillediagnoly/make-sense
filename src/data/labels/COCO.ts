export type COCOSegmentation = number[][]
export type COCOBBox = [number, number, number, number]

export type COCOInfo = {
    description: string;
}

export type COCOImage = {
    id: number;
    width: number;
    height: number;
    file_name: string;
    tags?: string[];
}

export type COCOCategory = {
    id: number;
    name: string;
}

export type COCOAnnotation = {
    id: number;
    category_id: number;
    iscrowd: number;
    segmentation: COCOSegmentation;
    image_id: number;
    area: number;
    bbox: COCOBBox;
}

export type COCOMeasurementConfig = { [functionId: string]: number[] }

// What an imported file may hold: a flat list of category ids per function, or a list of
// groups of ids (one group per measurement, as in a file merged from several projects)
export type COCOMeasurementConfigInput = { [functionId: string]: number[] | number[][] }

export type COCOTagGroup = {
    name: string;
    tags: string[];
}

export type COCOObject = {
    info: COCOInfo,
    images: COCOImage[],
    annotations: COCOAnnotation[],
    categories: COCOCategory[],
    meas_config?: COCOMeasurementConfigInput,
    tag_names?: string[],
    tag_groups?: COCOTagGroup[]
}