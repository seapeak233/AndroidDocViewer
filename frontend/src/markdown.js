import { installReader } from './reader.js'
import { processor } from './worker.js'

installReader(processor)
